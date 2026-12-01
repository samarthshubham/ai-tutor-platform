package io.github.samarthshubham.tutor.practice.config;

import java.security.SecureRandom;
import java.util.random.RandomGenerator;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;

@Configuration
@EnableScheduling
class GenerationExecutorConfig {

  @Bean
  RandomGenerator adaptiveRandom() {
    return new SecureRandom();
  }

  @Bean
  ThreadPoolTaskScheduler sessionEventScheduler() {
    var scheduler = new ThreadPoolTaskScheduler();
    scheduler.setThreadNamePrefix("session-events-");
    return scheduler;
  }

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
  ThreadPoolTaskExecutor adaptiveGenerationExecutor() {
    var executor = new ThreadPoolTaskExecutor();
    executor.setCorePoolSize(2);
    executor.setMaxPoolSize(2);
    executor.setQueueCapacity(0);
    executor.setThreadNamePrefix("adaptive-generation-");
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
