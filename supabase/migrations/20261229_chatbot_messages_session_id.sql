-- PM 2026-12-29: a chatbot message carried no session id.
--
-- chatbot_sessions is keyed by user_id - one row per person, not per
-- session - so an individual session was never persisted at all. The ended
-- ones lived in db().chatbotHistory, which is process memory: after a cold
-- lambda, chatbotSessionById could no longer find a dismissed session, and
-- My Queries showed its row with "0 exchanges" even though every message
-- was still sitting in chatbot_messages.
--
-- The messages were never the problem. Knowing which conversation they
-- belonged to was.
alter table if exists chatbot_messages
  add column if not exists session_id text;

create index if not exists chatbot_messages_session_idx
  on chatbot_messages (user_id, session_id, created_at);
