package io.github.samarthshubham.tutor.ai.config;

import io.github.samarthshubham.tutor.ai.prompt.PromptCatalog;
import org.springframework.ai.anthropic.AnthropicChatOptions;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.prompt.ChatOptions;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.core.io.support.ResourcePatternResolver;

@Configuration
@EnableConfigurationProperties(AiProperties.class)
public class AiConfig {

  @Bean
  static AiProfileCheck aiProfileCheck(Environment environment) {
    return new AiProfileCheck(environment);
  }

  @Bean("questionGenerationChatClient")
  @Profile("cloud")
  ChatClient cloudQuestionGenerationChatClient(ChatModel model, AiProperties properties) {
    return ChatClient.builder(model)
        .defaultOptions(
            AnthropicChatOptions.builder()
                .timeout(properties.timeout().generation())
                .temperature(0.2))
        .build();
  }

  @Bean("gradingChatClient")
  @Profile("cloud")
  ChatClient cloudGradingChatClient(ChatModel model, AiProperties properties) {
    return ChatClient.builder(model)
        .defaultOptions(
            AnthropicChatOptions.builder().timeout(properties.timeout().grading()).temperature(0.2))
        .build();
  }

  @Bean({"questionGenerationChatClient", "gradingChatClient"})
  @Profile("fake-ai")
  ChatClient fakeQuestionGenerationChatClient(ChatModel model) {
    return ChatClient.builder(model).defaultOptions(ChatOptions.builder().temperature(0.2)).build();
  }

  @Bean
  PromptCatalog promptCatalog(ResourcePatternResolver resolver) {
    return new PromptCatalog(resolver, PromptCatalog.DEFAULT_LOCATION);
  }
}
