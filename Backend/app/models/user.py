from sqlalchemy import Column, String, TIMESTAMP, Boolean, func
from sqlalchemy.orm import relationship
from sqlalchemy.dialects.mysql import INTEGER, ENUM
from app.core.database import Base


class User(Base):
    """
    Maps to the `users` table. Replaces v1's shared `parties` table for
    login purposes — only ADMIN and COMMISSION_AGENT roles exist here;
    buyers/suppliers never log in and live in their own tables instead.

    is_approved tracks the signup review separately from active_status,
    which the Admin can later use to suspend or reinstate an approved agent.
    """

    __tablename__ = "users"

    user_id = Column(INTEGER(unsigned=True), primary_key=True, autoincrement=True)

    name = Column(String(100), nullable=False)
    email = Column(String(100), unique=True, nullable=False)
    phone = Column(String(13), nullable=True)
    cnic = Column(String(15), unique=True, nullable=True)

    password_hash = Column(String(255), nullable=False)

    role = Column(ENUM("ADMIN", "COMMISSION_AGENT"), nullable=False)

    active_status = Column(Boolean, nullable=False, server_default="1")
    is_approved = Column(Boolean, nullable=False, server_default="1")

    created_at = Column(TIMESTAMP, server_default=func.current_timestamp())
    updated_at = Column(
        TIMESTAMP,
        server_default=func.current_timestamp(),
        onupdate=func.current_timestamp(),
    )

    # One-to-one — only populated when role == 'COMMISSION_AGENT'
    commission_agent = relationship(
        "CommissionAgent",
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )

    def __repr__(self):
        return f"<User user_id={self.user_id} role={self.role} name={self.name!r}>"