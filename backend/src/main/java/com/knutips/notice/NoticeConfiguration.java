package com.knutips.notice;

import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

@Configuration
@EnableScheduling
@EnableConfigurationProperties(NoticeProperties.class)
class NoticeConfiguration {

	// 맥에서 시험할 때처럼, 켜면서 한 번만 모으고 싶을 때 쓴다
	@Bean
	@ConditionalOnBooleanProperty("knutips.notices.collect-on-start")
	ApplicationRunner collectNoticesOnStart(NoticeCollector collector) {
		return args -> collector.collect();
	}

}
