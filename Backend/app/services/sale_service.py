from typing import Iterable, List
from decimal import Decimal
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from fastapi import HTTPException

from app.models.sale import Sale
from app.models.sale_item import SaleItem
from app.models.buyer import Buyer
from app.models.commission import Commission
from app.models.commission_agent import CommissionAgent
from app.models.consignment import Consignment
from app.models.user import User
from app.schemas.sale import SaleCreate, SaleStatusUpdate
from app.services.buyer_service import get_buyer
from app.services.consignment_service import (
    get_consignment_for_update,
    get_consignment_labels,
    get_consignment_raw,
)
from app.services.commission_service import create_commissions_for_sale
from app.services.account_service import get_account, record_transaction


async def _hydrate_sales(db: AsyncSession, sales: Iterable[Sale]) -> List[Sale]:
    """
    Fills in what SaleRead documents as "populated by the service layer", none
    of which is a column and none of which anything else sets: buyer_name,
    agent_name, and on every line product_name / unit / supplier_name /
    commission_amount (None until the sale is completed). Expects `items` to
    be loaded already (see _load_sales). A fixed handful of queries however
    many sales are passed — not one per sale.
    """
    sales = list(sales)
    if not sales:
        return sales
    lines = [item for sale in sales for item in sale.items]

    buyer_names = dict(
        (await db.execute(
            select(Buyer.buyer_id, Buyer.name).where(Buyer.buyer_id.in_({s.buyer_id for s in sales}))
        )).all()
    )
    agent_names = dict(
        (await db.execute(
            select(CommissionAgent.agent_id, User.name)
            .join(User, CommissionAgent.user_id == User.user_id)
            .where(CommissionAgent.agent_id.in_({s.agent_id for s in sales}))
        )).all()
    )
    labels = await get_consignment_labels(db, (i.consignment_id for i in lines))
    commissions = {}
    if lines:
        commissions = dict(
            (await db.execute(
                select(Commission.sale_item_id, Commission.commission_amount)
                .where(Commission.sale_item_id.in_({i.sale_item_id for i in lines}))
            )).all()
        )

    for sale in sales:
        sale.buyer_name = buyer_names.get(sale.buyer_id)
        sale.agent_name = agent_names.get(sale.agent_id)
        for item in sale.items:
            label = labels.get(item.consignment_id, {})
            item.product_name = label.get("product_name")
            item.unit = label.get("unit")
            item.supplier_name = label.get("supplier_name")
            item.commission_amount = commissions.get(item.sale_item_id)
    return sales


async def _load_sales(db: AsyncSession, *conditions, skip: int = 0, limit: int = None) -> List[Sale]:
    """
    Sales WITH their lines, hydrated. `items` must be eager-loaded: async
    SQLAlchemy can't lazy-load it while the response is being serialised, which
    is what made every sale endpoint return a 500. populate_existing refreshes a
    Sale that is already in this session (e.g. one just created/modified) so
    its lines are loaded too.
    """
    stmt = (
        select(Sale)
        .options(selectinload(Sale.items))
        .where(*conditions)
        .order_by(Sale.sale_id)
        .execution_options(populate_existing=True)
    )
    if limit is not None:
        stmt = stmt.offset(skip).limit(limit)
    result = await db.execute(stmt)
    return await _hydrate_sales(db, result.scalars().all())


async def create_sale(db: AsyncSession, agent_id: int, created_by: int, data: SaleCreate) -> Sale:
    """
    AgentCreateSale.jsx. Second of the two core workflow steps (the
    first is consignment_service.create_consignment) — now handles
    MULTIPLE line items per sale instead of v1's single-item order.

    rate_per_unit/line totals are computed here from each consignment's
    selling_price_per_unit, never accepted from the client — same rule
    v1 applied. Each referenced consignment is row-locked individually
    before its stock is checked/deducted, same reasoning as v1's
    single-consignment lock, just applied per item in sequence.

    ASSUMPTION (commission-agent business model): total_amount charged
    to the buyer equals the subtotal of what they're buying — the
    agent's commission is not an added buyer-side fee, it comes out of
    what's later settled with the supplier. commission_amount on this
    header stays 0 until the sale is marked 'completed' (see
    update_status below), same trigger-on-completion pattern v1 used.

    Also posts a 'sale' transaction to the BUYER's account (debit —
    increases what the buyer owes) once total_amount is known — this
    was missing entirely until account_service.py existed to post it
    through. This is also the debit that payment_service.py's FIFO
    allocation will later be paying down.

    created_by is the authenticated user's user_id, distinct from
    agent_id (commission_agents.agent_id).

    Ownership: the buyer and every consignment must belong to this agent (404
    otherwise) — both come straight from the client, so without this an agent
    could debit another agent's buyer or sell another agent's stock. Checked
    before anything is written.
    """
    await get_buyer(db, data.buyer_id, agent_id)  # 404 if it isn't this agent's buyer

    sale = Sale(
        agent_id=agent_id,
        buyer_id=data.buyer_id,
        payment_term=data.payment_term,
        status="pending",
        payment_status="unpaid",
    )
    db.add(sale)
    await db.flush()  # need sale.sale_id before creating sale_items

    subtotal = Decimal("0.00")

    for item_data in data.items:
        consignment = await get_consignment_for_update(db, item_data.consignment_id)

        if consignment.agent_id != agent_id:
            raise HTTPException(status_code=404, detail="Consignment not found")

        if consignment.status != "confirmed":
            raise HTTPException(
                status_code=400,
                detail=f"Consignment {consignment.consignment_id} is not available for sale",
            )

        quantity_remaining = consignment.quantity_consigned - consignment.quantity_sold
        if item_data.quantity > quantity_remaining:
            raise HTTPException(
                status_code=400,
                detail=f"Requested quantity exceeds available stock for consignment {consignment.consignment_id}",
            )

        rate_per_unit = consignment.selling_price_per_unit
        line_total = rate_per_unit * item_data.quantity

        sale_item = SaleItem(
            sale_id=sale.sale_id,
            consignment_id=consignment.consignment_id,
            quantity=item_data.quantity,
            rate_per_unit=rate_per_unit,
            total_amount=line_total,
        )
        db.add(sale_item)

        consignment.quantity_sold += item_data.quantity
        if (consignment.quantity_consigned - consignment.quantity_sold) == 0:
            consignment.status = "completed"

        subtotal += line_total

    sale.subtotal = subtotal
    sale.total_amount = subtotal  # commission is not added on top — see docstring

    buyer_account = await get_account(db, buyer_id=data.buyer_id)
    await record_transaction(
        db,
        account_id=buyer_account.account_id,
        transaction_type="sale",
        description=f"Sale #{sale.sale_id}",
        created_by=created_by,
        debit_amount=sale.total_amount,  # increases what the buyer owes
        reference_type="sale",
        reference_id=sale.sale_id,
    )

    await db.commit()
    # Re-read with lines + display fields. (Returning `sale` as-is here made the
    # response fail AFTER the sale, ledger debit and stock deduction had already
    # been committed — the agent saw a 500 and would retry, double-booking it.)
    return await get_sale(db, sale.sale_id)


async def _get_sale_raw(db: AsyncSession, sale_id: int) -> Sale:
    """The bare row, for code about to modify it (update_status)."""
    result = await db.execute(select(Sale).where(Sale.sale_id == sale_id))
    sale = result.scalar_one_or_none()
    if not sale:
        raise HTTPException(status_code=404, detail="Sale not found")
    return sale


async def get_sale(db: AsyncSession, sale_id: int) -> Sale:
    sales = await _load_sales(db, Sale.sale_id == sale_id)
    if not sales:
        raise HTTPException(status_code=404, detail="Sale not found")
    return sales[0]


async def list_sales_for_agent(db: AsyncSession, agent_id: int) -> List[Sale]:
    """AgentSales.jsx — sales this agent has created."""
    return await _load_sales(db, Sale.agent_id == agent_id)


async def list_sales_for_buyer(db: AsyncSession, buyer_id: int) -> List[Sale]:
    """AgentLedger.jsx — a given buyer's sale history."""
    return await _load_sales(db, Sale.buyer_id == buyer_id)


async def list_all_sales(db: AsyncSession, skip: int = 0, limit: int = 100) -> List[Sale]:
    """AdminSalesOverview.jsx — every sale in the system, unfiltered."""
    return await _load_sales(db, skip=skip, limit=limit)


VALID_SALE_TRANSITIONS = {
    "pending": {"confirmed", "cancelled"},
    "confirmed": {"completed", "cancelled"},
    "completed": set(),
    "cancelled": set(),
}


async def update_status(
    db: AsyncSession, sale_id: int, agent_id: int, created_by: int, data: SaleStatusUpdate
) -> Sale:
    """
    Transitioning to 'completed' creates one Commission row per
    sale_item via commission_service.create_commissions_for_sale, which
    also posts the earned amount straight to the agent's own account
    (see that function's docstring for why there's no separate payout
    step). Transitioning to 'cancelled' restores each item's quantity
    back to its consignment, reopening it if it had auto-completed from
    selling out — mirrors consignment_service.update_status's restore
    pattern.

    created_by is the authenticated user's user_id (NOT agent_id — the
    commission's ledger posting is recorded against users.user_id, a
    different id than commission_agents.agent_id) — the router supplies
    both from the same authenticated session.
    """
    sale = await _get_sale_raw(db, sale_id)
    if sale.agent_id != agent_id:
        raise HTTPException(status_code=403, detail="This sale does not belong to you")

    if data.status not in VALID_SALE_TRANSITIONS.get(sale.status, set()):
        if sale.status == "completed" and data.status == "cancelled":
            raise HTTPException(
                status_code=400,
                detail="Cannot cancel a completed sale — process a refund instead",
            )
        raise HTTPException(
            status_code=400,
            detail=f"Cannot change sale status from '{sale.status}' to '{data.status}'",
        )

    if data.status == "cancelled":
        items_result = await db.execute(select(SaleItem).where(SaleItem.sale_id == sale.sale_id))
        for item in items_result.scalars().all():
            consignment = await get_consignment_raw(db, item.consignment_id)
            consignment.quantity_sold -= item.quantity
            if consignment.status == "completed":
                consignment.status = "confirmed"

        # Reverse the original 'sale' debit posted at creation — without
        # this, a cancelled sale would permanently inflate the buyer's
        # owed balance. Uses a credit (opposite side) rather than
        # deleting the original row, so the ledger keeps a full history
        # instead of silently erasing the original entry.
        buyer_account = await get_account(db, buyer_id=sale.buyer_id)
        await record_transaction(
            db,
            account_id=buyer_account.account_id,
            transaction_type="adjustment",
            description=f"Reversal — Sale #{sale.sale_id} cancelled",
            created_by=created_by,
            credit_amount=sale.total_amount,
            reference_type="sale",
            reference_id=sale.sale_id,
        )

    sale.status = data.status

    if data.status == "completed":
        await create_commissions_for_sale(db, sale, created_by)

    await db.commit()
    return await get_sale(db, sale.sale_id)  # with lines + display fields (incl. new commissions)
