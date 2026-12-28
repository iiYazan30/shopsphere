-- One account per person, for the whole marketplace. The course's `customers` rows are per store.
CREATE TABLE users (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  email         VARCHAR(190)    NOT NULL,
  password_hash VARCHAR(100)    NOT NULL,            -- bcrypt, never the password
  full_name     VARCHAR(120)    NOT NULL,
  role          ENUM('customer','merchant','admin') NOT NULL DEFAULT 'customer',
  tenant_id     INT UNSIGNED    NULL,                -- the business a merchant works for
  status        ENUM('active','disabled') NOT NULL DEFAULT 'active',
  created_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  CONSTRAINT fk_users_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id),
  CONSTRAINT ck_users_merchant_has_tenant CHECK ((role = 'merchant') = (tenant_id IS NOT NULL))
) ENGINE=InnoDB;
