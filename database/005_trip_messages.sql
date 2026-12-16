-- 005_trip_messages (MariaDB, live mode): a short message thread on each trip. WRITTEN 16 Dec 2026, NOT APPLIED.
-- Run after 004_contact_phone.sql. Safe to re-run. The app decides who may read and write (people on the trip only).
CREATE TABLE IF NOT EXISTS trip_messages (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    ride_id VARCHAR(255) NOT NULL,
    author_id VARCHAR(255) NOT NULL,
    text VARCHAR(1000) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_trip_messages_ride (ride_id, id),
    FOREIGN KEY (ride_id) REFERENCES rides(id) ON DELETE CASCADE,
    FOREIGN KEY (author_id) REFERENCES users(id)
);
