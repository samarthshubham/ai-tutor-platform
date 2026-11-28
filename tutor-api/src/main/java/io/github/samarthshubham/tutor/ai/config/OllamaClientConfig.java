package io.github.samarthshubham.tutor.ai.config;

import java.time.Duration;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.model.ollama.autoconfigure.OllamaConnectionDetails;
import org.springframework.ai.ollama.OllamaChatModel;
import org.springframework.ai.ollama.api.OllamaApi;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.retry.RetryPolicy;
import org.springframework.core.retry.RetryTemplate;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

@Configuration
@Profile({"ollama", "cloud"})
public class OllamaClientConfig {

  static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(5);

  @Bean
  OllamaApi ollamaApi(OllamaConnectionDetails connectionDetails, AiProperties properties) {
    var chat = requestFactory(properties.timeout().ping());
    var embedding = requestFactory(properties.timeout().indexing());
    return OllamaApi.builder()
        .baseUrl(connectionDetails.getBaseUrl())
        .restClientBuilder(
            RestClient.builder()
                .requestFactory((uri, method) ->
                    (uri.getPath().endsWith("/api/embed") ? embedding : chat)
                        .createRequest(uri, method)))
        .build();
  }

  @Bean("questionGenerationChatClient")
  @Profile("ollama")
  ChatClient ollamaQuestionGenerationChatClient(
      OllamaConnectionDetails connectionDetails,
      AiProperties properties,
      OllamaChatModel chatModel) {
    return structuredClient(connectionDetails, properties.timeout().generation(), chatModel);
  }

  @Bean("gradingChatClient")
  @Profile("ollama")
  ChatClient ollamaGradingChatClient(
      OllamaConnectionDetails connectionDetails,
      AiProperties properties,
      OllamaChatModel chatModel) {
    return structuredClient(connectionDetails, properties.timeout().grading(), chatModel);
  }

  private ChatClient structuredClient(
      OllamaConnectionDetails connectionDetails, Duration timeout, OllamaChatModel chatModel) {
    var client =
        OllamaApi.builder()
            .baseUrl(connectionDetails.getBaseUrl())
            .restClientBuilder(RestClient.builder().requestFactory(requestFactory(timeout)))
            .build();
    var generationModel =
        OllamaChatModel.builder()
            .ollamaApi(client)
            .options(chatModel.getOptions().mutate().temperature(0.2).format("json").build())
            .retryTemplate(new RetryTemplate(RetryPolicy.builder().maxRetries(0).build()))
            .build();
    return ChatClient.create(generationModel);
  }

  private static SimpleClientHttpRequestFactory requestFactory(Duration readTimeout) {
    SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
    factory.setConnectTimeout(CONNECT_TIMEOUT);
    factory.setReadTimeout(readTimeout);
    return factory;
  }
}
