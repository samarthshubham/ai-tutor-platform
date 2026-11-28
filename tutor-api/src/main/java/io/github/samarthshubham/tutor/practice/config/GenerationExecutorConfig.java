package io.github.samarthshubham.tutor.practice.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

@Configuration
class GenerationExecutorConfig {

  @Bean
  ThreadPoolTaskExecutor gradingExecutor() {
    var executor = new ThreadPoolTaskExecutor();
    executor.setCorePoolSize(2);
    executor.setMaxPoolSize(2);
    executor.setQueueCapacity(50);
    executor.setThreadNamePrefix("answer-grading-");
    return executor;
  }

  @Bean
  ThreadPoolTaskExecutor questionGenerationExecutor() {
    var executor = new ThreadPoolTaskExecutor();
    // Serialize jobs so the next duplicate check sees previously committed drafts.
    executor.setCorePoolSize(1);
    executor.setMaxPoolSize(1);
    executor.setQueueCapacity(50);
    executor.setThreadNamePrefix("question-generation-");
    return executor;
  }
}
