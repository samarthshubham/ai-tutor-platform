package io.github.samarthshubham.tutor.cms.service;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Repository
class LessonIndexStore {

  private final JdbcTemplate jdbc;
  private final Clock clock;

  LessonIndexStore(JdbcTemplate jdbc, Clock clock) {
    this.jdbc = jdbc;
    this.clock = clock;
  }

  LessonIndexView status(UUID id, Integer version) {
    if (version == null) {
      return LessonIndexView.notIndexed(id, null);
    }
    return jdbc.query(
        """
        select status, chunk_count, indexed_at, error
        from lesson_index where lesson_id = ? and version = ?
        """,
        (ResultSet row) ->
            row.next()
                ? new LessonIndexView(
                    id,
                    version,
                    LessonIndexView.Status.valueOf(row.getString("status")),
                    row.getInt("chunk_count"),
                    instant(row, "indexed_at"),
                    row.getString("error"))
                : LessonIndexView.notIndexed(id, version),
        id,
        version);
  }

  void start(UUID id, int version) {
    Timestamp now = Timestamp.from(clock.instant());
    jdbc.update(
        """
        insert into lesson_index (lesson_id, version, status, chunk_count, created_at, updated_at)
        values (?, ?, 'INDEXING', 0, ?, ?)
        on conflict (lesson_id) do update set
          version = excluded.version, status = excluded.status, chunk_count = 0,
          error = null, indexed_at = null, updated_at = excluded.updated_at
        """,
        id,
        version,
        now,
        now);
  }

  @Transactional(propagation = Propagation.REQUIRES_NEW)
  public void reject(UUID id, int version) {
    Timestamp now = Timestamp.from(clock.instant());
    jdbc.update(
        """
        insert into lesson_index
          (lesson_id, version, status, chunk_count, error, created_at, updated_at)
        select id, published_version, 'FAILED', 0, 'Indexing is busy. Retry later.', ?, ?
        from lesson where id = ? and published_version = ? and status <> 'ARCHIVED'
        for update
        on conflict (lesson_id) do update set
          version = excluded.version, status = excluded.status, chunk_count = 0,
          error = excluded.error, indexed_at = null, updated_at = excluded.updated_at
        """,
        now,
        now,
        id,
        version);
  }

  void indexed(UUID id, int version, int chunks) {
    Timestamp now = Timestamp.from(clock.instant());
    jdbc.update(
        """
        update lesson_index set status = 'INDEXED', chunk_count = ?, indexed_at = ?, updated_at = ?
        where lesson_id = ? and version = ?
        """,
        chunks,
        now,
        now,
        id,
        version);
  }

  void failed(UUID id, int version, String error) {
    jdbc.update(
        """
        update lesson_index set status = 'FAILED', error = ?, updated_at = ?
        where lesson_id = ? and version = ?
        """,
        error,
        Timestamp.from(clock.instant()),
        id,
        version);
  }

  void remove(UUID id) {
    jdbc.update("delete from lesson_index where lesson_id = ?", id);
  }

  void failStale() {
    Instant now = clock.instant();
    jdbc.update(
        """
        update lesson_index
        set status = 'FAILED', error = 'Indexing was interrupted', updated_at = ?
        where status = 'INDEXING' and updated_at < ?
        """,
        Timestamp.from(now),
        Timestamp.from(now.minus(Duration.ofMinutes(10))));
  }

  private static Instant instant(ResultSet row, String column) throws SQLException {
    Timestamp timestamp = row.getTimestamp(column);
    return timestamp == null ? null : timestamp.toInstant();
  }
}
