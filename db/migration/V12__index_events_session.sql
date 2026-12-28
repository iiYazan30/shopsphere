-- Everything one visitor did in a session.
CREATE INDEX idx_events_session ON events (session_id) INVISIBLE;
