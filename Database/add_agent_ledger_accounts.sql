USE agro_marketplace_v2;

ALTER TABLE accounts
    DROP CHECK chk_account_owner;

ALTER TABLE accounts
    ADD COLUMN agent_id INT UNSIGNED NULL AFTER supplier_id,
    ADD UNIQUE KEY uq_account_agent (agent_id),
    ADD CONSTRAINT fk_account_agent
        FOREIGN KEY (agent_id)
        REFERENCES commission_agents(agent_id)
        ON DELETE RESTRICT;

ALTER TABLE accounts
    ADD CONSTRAINT chk_account_owner
        CHECK (
            (buyer_id IS NOT NULL AND supplier_id IS NULL AND agent_id IS NULL)
            OR
            (buyer_id IS NULL AND supplier_id IS NOT NULL AND agent_id IS NULL)
            OR
            (buyer_id IS NULL AND supplier_id IS NULL AND agent_id IS NOT NULL)
        );
