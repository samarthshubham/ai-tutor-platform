package io.github.samarthshubham.tutor.mastery.chat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import io.github.samarthshubham.tutor.ai.fake.FakeChatModel;
import io.github.samarthshubham.tutor.support.IntegrationTest;
import io.github.samarthshubham.tutor.support.TestJwt;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.messages.Message;
import org.springframework.ai.chat.messages.MessageType;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Sinks;

class TutorChatIT extends IntegrationTest {
  private static final String CHAT = "/api/chat/conversations";
  private static final String FIRST = "Why do fern fronds uncurl?";
  @Autowired MockMvc mvc;
  @Autowired FakeChatModel model;
  @Autowired JdbcTemplate jdbc;
  private String student;
  private String otherStudent;
  private String courseId;
  private UUID studentId;

  @BeforeEach
  void prepare() throws Exception {
    var suffix = UUID.randomUUID();
    String teacher = TestJwt.bearer("teacher-" + suffix, "TEACHER");
    student = TestJwt.bearer("student-" + suffix, "STUDENT");
    otherStudent = TestJwt.bearer("other-" + suffix, "STUDENT");
    studentId = UUID.fromString(id(call(student, get("/api/me")).andExpect(status().isOk())));
    courseId =
        id(
            call(
                    teacher,
                    post("/api/courses"),
                    """
                    {"title":"Botany","subject":"Biology","gradeLevel":8}
                    """)
                .andExpect(status().isCreated()));
    call(
            teacher,
            post("/api/courses/" + courseId + "/enrollments"),
            "{\"studentId\":\"" + studentId + "\"}")
        .andExpect(status().isCreated());
  }

  @Test
  void streamsChunksRemembersTurnsAndDeletesHistory() throws Exception {
    String id = beginConversation();
    model.enqueueStream(Flux.just("Look at ", "the diagram."));
    reply(student, id, FIRST)
        .andExpect(status().isOk())
        .andExpect(content().contentTypeCompatibleWith(MediaType.TEXT_EVENT_STREAM))
        .andExpect(content().string(containsString("event:token\ndata: {\"text\":\"Look at \"}")))
        .andExpect(content().string(containsString("event:done\ndata: {\"sources\":[]}")));
    reply(student, id, "What should I look for?").andExpect(status().isOk());
    assertThat(
            model.lastStreamMessages().stream()
                .filter(m -> m.getMessageType() != MessageType.SYSTEM)
                .map(Message::getText))
        .containsExactly(
            "<student_message>" + FIRST + "</student_message>",
            "Look at the diagram.",
            "<student_message>What should I look for?</student_message>");
    call(student, get(CHAT)).andExpect(jsonPath("$[0].title").value(FIRST));
    call(student, get(messages(id)))
        .andExpect(jsonPath("$.length()").value(4))
        .andExpect(jsonPath("$[0].role").value("USER"))
        .andExpect(jsonPath("$[0].text").value(FIRST))
        .andExpect(jsonPath("$[1].role").value("ASSISTANT"))
        .andExpect(jsonPath("$[1].text").value("Look at the diagram."))
        .andExpect(jsonPath("$[1].createdAt").isNotEmpty());
    assertThat(outcomes()).containsExactly("OK", "OK");
    call(student, delete(CHAT + "/" + id)).andExpect(status().isNoContent());
    call(student, get(messages(id))).andExpect(status().isNotFound());
    assertThat(
            jdbc.queryForObject(
                "select count(*) from spring_ai_chat_memory where conversation_id = ?",
                Integer.class,
                id))
        .isZero();
  }

  @Test
  void leavesLegacyRowsIntactWhileHidingBadRepliesFromHistoryAndTheModel() throws Exception {
    String id = beginConversation();
    String oldReply = "<student_message>old text</student_message>";
    jdbc.update(
        """
        insert into spring_ai_chat_memory (conversation_id, content, type, "timestamp", sequence_id)
        values (?, 'Prior question', 'USER', timestamp '2026-01-01 00:00:00', 0),
               (?, ?, 'ASSISTANT', timestamp '2026-01-01 00:00:01', 1)
        """,
        id,
        id,
        oldReply);
    String row = legacyRow(id);

    model.enqueueStream(Flux.just("<lesson_", "content>Copied lesson"));
    model.enqueueStream(Flux.just("Look at how fern fronds grow."));
    reply(student, id, FIRST)
        .andExpect(status().isOk())
        .andExpect(content().string(not(containsString("lesson_content"))))
        .andExpect(content().string(containsString("event:done")));
    assertThat(
            model.lastStreamMessages().stream()
                .filter(m -> m.getMessageType() != MessageType.SYSTEM)
                .map(Message::getText))
        .containsExactly("<student_message>" + FIRST + "</student_message>");

    call(student, get(messages(id)))
        .andExpect(jsonPath("$.length()").value(3))
        .andExpect(jsonPath("$[0].text").value("Prior question"))
        .andExpect(jsonPath("$[1].text").value(FIRST))
        .andExpect(jsonPath("$[2].text").value("Look at how fern fronds grow."));
    assertThat(legacyRow(id)).isEqualTo(row);
    assertThat(outcomes()).containsExactly("OK");
  }

  private String legacyRow(String id) {
    return jdbc.queryForObject(
        "select ctid::text || ':' || content from spring_ai_chat_memory where conversation_id = ? and sequence_id = 1",
        String.class,
        id);
  }

  @Test
  void keepsConversationsAndMessagesPrivate() throws Exception {
    String id = beginConversation();
    call(otherStudent, post(CHAT), courseBody()).andExpect(status().isNotFound());
    call(otherStudent, get(CHAT)).andExpect(jsonPath("$.length()").value(0));
    call(otherStudent, get(messages(id))).andExpect(status().isNotFound());
    call(otherStudent, post(messages(id)), "{\"text\":\"Hello\"}").andExpect(status().isNotFound());
    call(otherStudent, delete(CHAT + "/" + id)).andExpect(status().isNotFound());
    assertThat(outcomes()).isEmpty();
  }

  @Test
  void sendsJsonBeforeTheFirstChunkAndAnEventAfterStreamingStarts() throws Exception {
    String id = beginConversation();
    model.enqueueStream(Flux.error(new IllegalStateException("private provider detail")));
    reply(student, id, FIRST)
        .andExpect(status().isServiceUnavailable())
        .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
        .andExpect(jsonPath("$.code").value("AI_UNAVAILABLE"));
    call(student, get(messages(id))).andExpect(jsonPath("$.length()").value(0));
    model.enqueueStream(
        Flux.just("Start here.")
            .concatWith(Flux.error(new IllegalStateException("private provider detail"))));
    reply(student, id, FIRST)
        .andExpect(status().isOk())
        .andExpect(content().string(containsString("event:token")))
        .andExpect(
            content().string(containsString("event:error\ndata: {\"code\":\"AI_UNAVAILABLE\"")))
        .andExpect(content().string(not(containsString("event:done"))));
    call(student, get(messages(id))).andExpect(jsonPath("$.length()").value(0));
    model.enqueueStream(Flux.just("Look at the diagram."));
    reply(student, id, FIRST)
        .andExpect(status().isOk())
        .andExpect(content().string(containsString("event:done")));
    call(student, get(messages(id)))
        .andExpect(jsonPath("$.length()").value(2))
        .andExpect(jsonPath("$[0].role").value("USER"))
        .andExpect(jsonPath("$[0].text").value(FIRST))
        .andExpect(jsonPath("$[1].text").value("Look at the diagram."));
    assertThat(outcomes()).containsExactly("ERROR", "ERROR", "OK");
    assertThat(
            jdbc.queryForList(
                "select error from ai_call_log where user_id = ? and outcome = 'ERROR'",
                String.class,
                studentId))
        .containsOnly("ERROR");
  }

  @Test
  void emptyReplyDoesNotSaveAnIncompleteTurn() throws Exception {
    String id = beginConversation();
    model.enqueueStream(Flux.empty());
    model.enqueueStream(Flux.empty());
    reply(student, id, FIRST)
        .andExpect(status().isServiceUnavailable())
        .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
        .andExpect(jsonPath("$.code").value("AI_UNAVAILABLE"));
    call(student, get(messages(id))).andExpect(jsonPath("$.length()").value(0));
    assertThat(outcomes()).containsExactly("INVALID_OUTPUT");
  }

  @Test
  void rejectsSendAndDeleteUntilTheActiveReplyCompletes() throws Exception {
    String id = beginConversation();
    var finish = Sinks.<String>empty();
    model.enqueueStream(Flux.just("Start here.").concatWith(finish.asMono()));
    var pending = startReply(student, id, FIRST);
    try {
      pending.getAsyncResult(5000);
      reply(student, id, "Can you explain further?").andExpect(status().isConflict());
      call(student, delete(CHAT + "/" + id)).andExpect(status().isConflict());
    } finally {
      finish.tryEmitEmpty();
    }
    finishReply(pending).andExpect(status().isOk());
    reply(student, id, "Can you explain further?").andExpect(status().isOk());
    call(student, delete(CHAT + "/" + id)).andExpect(status().isNoContent());
  }

  @Test
  void keepsTheModelInputWindowBoundedAndTruncatesTheTitle() throws Exception {
    String conversation = beginConversation();
    String first = "🌿".repeat(65);
    reply(student, conversation, first).andExpect(status().isOk());
    for (int i = 1; i <= 11; i++) {
      reply(student, conversation, "Question " + i).andExpect(status().isOk());
    }
    assertThat(
            model.lastStreamMessages().stream()
                .filter(m -> m.getMessageType() != MessageType.SYSTEM)
                .map(Message::getText)
                .toList())
        .hasSizeLessThanOrEqualTo(20)
        .doesNotContain(
            "<student_message>" + first + "</student_message>",
            "<student_message>Question 1</student_message>")
        .endsWith("<student_message>Question 11</student_message>");
    call(student, get(messages(conversation))).andExpect(jsonPath("$.length()").value(20));
    call(student, get(CHAT)).andExpect(jsonPath("$[0].title").value("🌿".repeat(60)));
  }

  private java.util.List<String> outcomes() {
    return jdbc.queryForList(
        "select outcome from ai_call_log where user_id = ? and feature = 'CHAT'",
        String.class,
        studentId);
  }

  private String beginConversation() throws Exception {
    return id(
        call(student, post(CHAT), courseBody())
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.title").value("New conversation")));
  }

  private String courseBody() {
    return "{\"courseId\":\"" + courseId + "\"}";
  }

  private String messages(String id) {
    return CHAT + "/" + id + "/messages";
  }

  private ResultActions reply(String token, String id, String text) throws Exception {
    return finishReply(startReply(token, id, text));
  }

  private MvcResult startReply(String token, String id, String text) throws Exception {
    return call(
            token,
            post(messages(id)).accept(MediaType.TEXT_EVENT_STREAM),
            "{\"text\":\"" + text + "\"}")
        .andExpect(request().asyncStarted())
        .andReturn();
  }

  private ResultActions finishReply(MvcResult pending) throws Exception {
    pending.getAsyncResult(5000);
    var response = mvc.perform(asyncDispatch(pending));
    var stream = response.andReturn();
    if (stream.getRequest().isAsyncStarted()) {
      stream.getAsyncResult(5000);
      return mvc.perform(asyncDispatch(stream));
    }
    return response;
  }

  private ResultActions call(String token, MockHttpServletRequestBuilder request) throws Exception {
    return mvc.perform(request.header(HttpHeaders.AUTHORIZATION, token));
  }

  private ResultActions call(String token, MockHttpServletRequestBuilder request, String body)
      throws Exception {
    return call(token, request.contentType(MediaType.APPLICATION_JSON).content(body));
  }

  private static String id(ResultActions result) throws Exception {
    return JsonPath.read(result.andReturn().getResponse().getContentAsString(), "$.id");
  }
}
