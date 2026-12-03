package io.github.samarthshubham.tutor.notify.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

@Configuration
class NotificationExecutorConfig {
  @Bean
  ThreadPoolTaskExecutor notificationExecutor() {
    var executor = new ThreadPoolTaskExecutor();
    executor.setCorePoolSize(1);
    executor.setMaxPoolSize(1);
    executor.setQueueCapacity(256);
    executor.setThreadNamePrefix("notification-");
    return executor;
  }
}
