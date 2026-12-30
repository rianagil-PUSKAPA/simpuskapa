-- SIM PUSKAPA | Payment Request Discussion
-- Apply once after taking a database backup.
-- The script is safe to re-run because all tables and indexes are created conditionally.

CREATE TABLE IF NOT EXISTS payment_discussion_threads (
  id VARCHAR(55) NOT NULL,
  payment_request_id VARCHAR(55) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY payment_discussion_threads_payment_request_id_key (payment_request_id),
  CONSTRAINT payment_discussion_threads_payment_request_id_fkey
    FOREIGN KEY (payment_request_id) REFERENCES payment_request(id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_discussion_participants (
  id VARCHAR(55) NOT NULL,
  thread_id VARCHAR(55) NOT NULL,
  employee_id VARCHAR(55) NOT NULL,
  role_snapshot VARCHAR(120) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  last_read_at DATETIME(3) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY payment_discussion_participants_thread_employee_key (thread_id, employee_id),
  KEY payment_discussion_participants_employee_id_idx (employee_id),
  CONSTRAINT payment_discussion_participants_thread_id_fkey
    FOREIGN KEY (thread_id) REFERENCES payment_discussion_threads(id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_discussion_messages (
  id VARCHAR(55) NOT NULL,
  thread_id VARCHAR(55) NOT NULL,
  sender_employee_id VARCHAR(55) NOT NULL,
  sender_name_snapshot VARCHAR(255) NOT NULL,
  body TEXT NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY payment_discussion_messages_thread_created_at_idx (thread_id, created_at),
  CONSTRAINT payment_discussion_messages_thread_id_fkey
    FOREIGN KEY (thread_id) REFERENCES payment_discussion_threads(id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


CREATE TABLE IF NOT EXISTS requisition_discussion_threads (
  id VARCHAR(55) NOT NULL,
  requisition_form_id VARCHAR(55) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY requisition_discussion_threads_requisition_form_id_key (requisition_form_id),
  CONSTRAINT requisition_discussion_threads_requisition_form_id_fkey
    FOREIGN KEY (requisition_form_id) REFERENCES requisition_form(id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS requisition_discussion_participants (
  id VARCHAR(55) NOT NULL,
  thread_id VARCHAR(55) NOT NULL,
  employee_id VARCHAR(55) NOT NULL,
  role_snapshot VARCHAR(120) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  last_read_at DATETIME(3) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY requisition_discussion_participants_thread_employee_key (thread_id, employee_id),
  KEY requisition_discussion_participants_employee_id_idx (employee_id),
  CONSTRAINT requisition_discussion_participants_thread_id_fkey
    FOREIGN KEY (thread_id) REFERENCES requisition_discussion_threads(id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS requisition_discussion_messages (
  id VARCHAR(55) NOT NULL,
  thread_id VARCHAR(55) NOT NULL,
  sender_employee_id VARCHAR(55) NOT NULL,
  sender_name_snapshot VARCHAR(255) NOT NULL,
  body TEXT NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY requisition_discussion_messages_thread_created_at_idx (thread_id, created_at),
  CONSTRAINT requisition_discussion_messages_thread_id_fkey
    FOREIGN KEY (thread_id) REFERENCES requisition_discussion_threads(id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
