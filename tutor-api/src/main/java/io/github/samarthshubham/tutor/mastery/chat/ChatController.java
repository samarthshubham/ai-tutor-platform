package io.github.samarthshubham.tutor.mastery.chat;

import io.github.samarthshubham.tutor.ai.api.AiRateLimiter;
import io.github.samarthshubham.tutor.ai.api.ChatChunk;
import io.github.samarthshubham.tutor.ai.api.ChatMessage;
import io.github.samarthshubham.tutor.common.api.AiUnavailableException;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.io.IOException;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.async.DeferredResult;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import reactor.core.Disposable;
import reactor.core.Disposables;
import reactor.core.scheduler.Schedulers;

@RestController
@RequestMapping("/api/chat/conversations")
@PreAuthorize("hasRole('STUDENT')")
class ChatController {
  private static final long TIMEOUT_MS = Duration.ofMinutes(2).toMillis();
  private static final String UNAVAILABLE = "The tutor is not available right now";

  private final ChatService chat;
  private final AiRateLimiter rateLimiter;

  ChatController(ChatService chat, AiRateLimiter rateLimiter) {
    this.rateLimiter = rateLimiter;
    this.chat = chat;
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public ConversationView create(CurrentUser user, @RequestBody @Valid CreateConversation request) {
    return chat.create(user, request.courseId());
  }

  @GetMapping
  public List<ConversationView> list(CurrentUser user) {
    return chat.list(user);
  }

  @GetMapping("/{id}/messages")
  public List<ChatMessage> history(CurrentUser user, @PathVariable UUID id) {
    return chat.history(user, id);
  }

  @PostMapping("/{id}/messages")
  public DeferredResult<SseEmitter> reply(
      CurrentUser user, @PathVariable UUID id, @RequestBody @Valid SendMessage request) {
    rateLimiter.check(user.id());
    var chunks = chat.reply(user, id, request.text());
    var emitter = new SseEmitter(TIMEOUT_MS);
    var result = new DeferredResult<SseEmitter>(TIMEOUT_MS);
    var subscription = Disposables.swap();
    var started = new AtomicBoolean();

    result.onTimeout(() -> {
      if (!started.get()) {
        result.setErrorResult(new AiUnavailableException(UNAVAILABLE));
        subscription.dispose();
      }
    });
    result.onError(error -> subscription.dispose());
    emitter.onTimeout(() -> {
      subscription.dispose();
      emitter.complete();
    });
    emitter.onError(error -> subscription.dispose());
    emitter.onCompletion(subscription::dispose);

    subscription.update(
        chunks
            .subscribeOn(Schedulers.boundedElastic())
            .subscribe(
                chunk -> {
                  if (started.compareAndSet(false, true) && !result.setResult(emitter)) {
                    subscription.dispose();
                    return;
                  }
                  if (chunk instanceof ChatChunk.Token token) {
                    send(emitter, "token", token, subscription);
                  } else if (chunk instanceof ChatChunk.Done done) {
                    send(emitter, "done", done, subscription);
                  }
                },
                error -> {
                  if (started.get()) {
                    send(
                        emitter,
                        "error",
                        new StreamError("AI_UNAVAILABLE", UNAVAILABLE),
                        subscription);
                    emitter.complete();
                  } else {
                    result.setErrorResult(error);
                  }
                },
                emitter::complete));
    return result;
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void delete(CurrentUser user, @PathVariable UUID id) {
    chat.delete(user, id);
  }

  private static void send(SseEmitter emitter, String event, Object data, Disposable subscription) {
    try {
      emitter.send(SseEmitter.event().name(event).data(data, MediaType.APPLICATION_JSON));
    } catch (IOException | IllegalStateException e) {
      subscription.dispose();
      emitter.completeWithError(e);
    }
  }

  record CreateConversation(@NotNull UUID courseId) {}

  record SendMessage(@NotBlank @Size(max = 2000) String text) {}

  record StreamError(String code, String message) {}
}
