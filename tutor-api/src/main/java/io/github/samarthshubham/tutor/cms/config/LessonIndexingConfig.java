package io.github.samarthshubham.tutor.cms.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

@Configuration
@EnableAsync
class LessonIndexingConfig {

  @Bean
  ThreadPoolTaskExecutor lessonIndexExecutor() {
    var executor = new ThreadPoolTaskExecutor();
    // One worker keeps publication, reindex and archive writes for a lesson serialized.
    executor.setCorePoolSize(1);
    executor.setMaxPoolSize(1);
    executor.setQueueCapacity(100);
    executor.setThreadNamePrefix("lesson-index-");
    return executor;
  }
}
