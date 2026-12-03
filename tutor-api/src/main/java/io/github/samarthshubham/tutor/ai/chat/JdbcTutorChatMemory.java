package io.github.samarthshubham.tutor.ai.chat;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;
import org.springframework.ai.chat.memory.ChatMemory;
import org.springframework.ai.chat.memory.repository.jdbc.JdbcChatMemoryRepository;
import org.springframework.ai.chat.memory.repository.jdbc.PostgresChatMemoryRepositoryDialect;
import org.springframework.ai.chat.messages.Message;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
final class JdbcTutorChatMemory implements ChatMemory {
  static final int WINDOW = 20;

  private final JdbcTemplate jdbc;
  private final Clock clock;
  private final JdbcChatMemoryRepository repository;

  JdbcTutorChatMemory(JdbcTemplate jdbc, Clock clock) {
    this.jdbc = jdbc;
    this.clock = clock;
    this.repository =
        JdbcChatMemoryRepository.builder()
            .jdbcTemplate(jdbc)
            .dialect(
                new PostgresChatMemoryRepositoryDialect() {
                  @Override
                  public String getSelectMessagesSql() {
                    return """
                    select content, type, "timestamp"
                    from (
                        select content, type, "timestamp", sequence_id
                        from spring_ai_chat_memory
                        where conversation_id = ?
                        order by sequence_id desc
                        limit %d
                    ) recent
                    order by sequence_id
                    """
                        .formatted(WINDOW);
                  }
                })
            .build();
  }

  @Override
  public List<Message> get(String id) {
    return repository.findByConversationId(id);
  }

  @Override
  public void add(String id, List<Message> exchange) {
    // The JDBC repository's saveAll replaces rows. Insert the completed pair in one statement.
    jdbc.update(
        """
        insert into spring_ai_chat_memory (conversation_id, content, type, "timestamp", sequence_id)
        select ?, message.content, message.type, ?, prior.sequence_id + message.ordinal
        from (
            select coalesce(max(sequence_id), -1) as sequence_id
            from spring_ai_chat_memory where conversation_id = ?
        ) prior
        cross join (values (?, 'USER', 1), (?, 'ASSISTANT', 2)) message(content, type, ordinal)
        """,
        id,
        Timestamp.from(clock.instant()),
        id,
        exchange.getFirst().getText(),
        exchange.getLast().getText());
  }

  @Override
  public void clear(String id) {
    repository.deleteByConversationId(id);
  }
}
