const DEMO_SALES = [
  {
    id: 4108,
    sale_date: "2026-12-23T10:15:00",
    agent_name: "Rafiq Traders",
    buyer_name: "Green Valley Store",
    items_count: 3,
    total_amount: 184500,
    commission_amount: 9225,
    status: "completed",
  },
  {
    id: 4107,
    sale_date: "2026-12-22T14:40:00",
    agent_name: "Al-Barakah Commission House",
    buyer_name: "City Produce Market",
    items_count: 2,
    total_amount: 97500,
    commission_amount: 4875,
    status: "in_progress",
  },
  {
    id: 4106,
    sale_date: "2026-12-20T09:05:00",
    agent_name: "Rafiq Traders",
    buyer_name: "Anwar Wholesale",
    items_count: 1,
    total_amount: 126000,
    commission_amount: 6300,
    status: "completed",
  },
  {
    id: 4105,
    sale_date: "2026-12-18T11:20:00",
    agent_name: "Green Market Commission",
    buyer_name: "Green Valley Store",
    items_count: 4,
    total_amount: 212000,
    commission_amount: 10600,
    status: "completed",
  },
  {
    id: 4104,
    sale_date: "2026-12-16T16:10:00",
    agent_name: "Al-Barakah Commission House",
    buyer_name: "City Produce Market",
    items_count: 2,
    total_amount: 73500,
    commission_amount: 3675,
    status: "draft",
  },
];

const DEMO_COMMISSIONS = DEMO_SALES
  .filter((sale) => sale.status === "completed")
  .map((sale) => ({
    id: 8200 + sale.id - 4100,
    created_at: sale.sale_date,
    agent_id: {
      "Rafiq Traders": 101,
      "Al-Barakah Commission House": 102,
      "Green Market Commission": 103,
    }[sale.agent_name],
    agent_name: sale.agent_name,
    sale_id: sale.id,
    buyer_name: sale.buyer_name,
    sale_amount: sale.total_amount,
    rate: 0.05,
    commission_amount: sale.commission_amount,
  }));

const DEMO_BUYERS = [
  { id: 201, name: "Green Valley Store", phone: "03001234567", city: "Lahore", is_active: true, outstanding_balance: 78000 },
  { id: 202, name: "City Produce Market", phone: "03011234567", city: "Karachi", is_active: true, outstanding_balance: 42500 },
  { id: 203, name: "Anwar Wholesale", phone: "03021234567", city: "Multan", is_active: true, outstanding_balance: 126000 },
  { id: 204, name: "Sunrise Grocers", phone: "03031234567", city: "Faisalabad", is_active: false, outstanding_balance: 0 },
];

const DEMO_SUPPLIERS = [
  { id: 301, name: "Ahmed Farms", phone: "03101234567", city: "Multan", is_active: true, outstanding_balance: 89500 },
  { id: 302, name: "Rehman Produce", phone: "03111234567", city: "Hyderabad", is_active: true, outstanding_balance: 54000 },
  { id: 303, name: "Green Acres Co-op", phone: "03121234567", city: "Lahore", is_active: true, outstanding_balance: 0 },
  { id: 304, name: "Noor Orchard", phone: "03131234567", city: "Sahiwal", is_active: false, outstanding_balance: 23750 },
];

const ACTIVITY_DATES = [
  "2026-12-23T10:15:00",
  "2026-12-20T09:05:00",
  "2026-12-12T14:40:00",
  "2026-11-24T11:20:00",
];

function filterByDate(rows, startDate, endDate, dateField) {
  return rows.filter((row) => {
    const date = row[dateField]?.slice(0, 10);
    return (!startDate || date >= startDate) && (!endDate || date <= endDate);
  });
}

export function getDemoSales({ startDate, endDate, status, query } = {}) {
  const normalizedQuery = query?.toLowerCase();
  return filterByDate(DEMO_SALES, startDate, endDate, "sale_date").filter((sale) => {
    const matchesStatus = !status || sale.status === status;
    const matchesQuery =
      !normalizedQuery ||
      `${sale.id} ${sale.agent_name} ${sale.buyer_name}`.toLowerCase().includes(normalizedQuery);
    return matchesStatus && matchesQuery;
  });
}

export function getDemoCommissions({ startDate, endDate, query } = {}) {
  const normalizedQuery = query?.toLowerCase();
  return filterByDate(DEMO_COMMISSIONS, startDate, endDate, "created_at").filter(
    (commission) =>
      !normalizedQuery ||
      `${commission.agent_name} ${commission.buyer_name} ${commission.sale_id}`
        .toLowerCase()
        .includes(normalizedQuery)
  );
}

export function getDemoBalances(partyType) {
  const parties = partyType === "buyer" ? DEMO_BUYERS : DEMO_SUPPLIERS;
  return parties.map((party, index) => ({
    ...party,
    last_activity_at: ACTIVITY_DATES[index],
  }));
}

export function getDemoBuyersSuppliers() {
  return {
    buyers: DEMO_BUYERS,
    suppliers: DEMO_SUPPLIERS,
  };
}
