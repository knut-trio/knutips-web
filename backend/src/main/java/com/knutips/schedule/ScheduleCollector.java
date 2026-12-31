package com.knutips.schedule;

import java.time.Duration;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.RestClient;

import com.knutips.notice.NoticeProperties;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

// 학교 홈페이지의 학사일정을 이번 달부터 1년 뒤까지 모은다
@Component
class ScheduleCollector {

	private static final Logger log = LoggerFactory.getLogger(ScheduleCollector.class);

	private static final Duration TIMEOUT = Duration.ofSeconds(20);

	private static final int MONTHS = 13;

	private final SchoolEventRepository schoolEventRepository;

	private final NoticeProperties properties;

	private final JsonMapper jsonMapper;

	private final TransactionTemplate transaction;

	private final RestClient restClient;

	private final boolean turnedOn;

	ScheduleCollector(SchoolEventRepository schoolEventRepository, NoticeProperties properties, JsonMapper jsonMapper,
			TransactionTemplate transaction, @Value("${knutips.notices.cron}") String cron) {
		JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory();
		requestFactory.setReadTimeout(TIMEOUT);
		this.restClient = RestClient.builder().baseUrl(properties.baseUrl()).requestFactory(requestFactory).build();
		this.schoolEventRepository = schoolEventRepository;
		this.properties = properties;
		this.jsonMapper = jsonMapper;
		this.transaction = transaction;
		this.turnedOn = !cron.equals(Scheduled.CRON_DISABLED);
	}

	// 처음 배포한 날에도 다음 모을 시각까지 비어 있지 않게 한다
	@EventListener(ApplicationReadyEvent.class)
	void collectFirst() {
		if (turnedOn && schoolEventRepository.count() == 0) {
			collect();
		}
	}

	// 공지와 같은 시각에 모은다. 한 달이라도 못 읽으면 지금 있는 일정을 그대로 둔다
	@Scheduled(cron = "${knutips.notices.cron}", zone = "Asia/Seoul")
	void collect() {
		try {
			Collection<SchoolEvent> events = readAll();
			if (events.isEmpty()) {
				throw new IllegalStateException("학사일정이 하나도 없다");
			}
			// 학교가 지우거나 옮긴 일정이 남지 않게 통째로 바꾼다
			transaction.executeWithoutResult(status -> {
				schoolEventRepository.deleteAllInBatch();
				schoolEventRepository.saveAll(events);
			});
			log.info("학사일정 {}개를 저장했다", events.size());
		}
		catch (RuntimeException e) {
			log.error("학사일정을 모으지 못했다", e);
		}
	}

	private Collection<SchoolEvent> readAll() {
		YearMonth month = YearMonth.now(ZoneId.of("Asia/Seoul"));
		// 두 달에 걸친 일정은 두 번 나온다
		Map<Long, SchoolEvent> events = new LinkedHashMap<>();
		for (int i = 0; i < MONTHS; i++) {
			pause();
			for (JsonNode event : read(month.plusMonths(i))) {
				long id = event.path("cntNo").asLong();
				events.put(id, new SchoolEvent(id, event.path("subject").asString().strip(),
						LocalDate.parse(event.path("startDate").asString()), LocalDate.parse(event.path("endDate").asString())));
			}
		}
		return events.values();
	}

	private JsonNode read(YearMonth month) {
		String body = restClient.get().uri("/prog/schedule/kor/1/schedule.do?rdate={month}", month).retrieve().body(String.class);
		JsonNode events = jsonMapper.readTree(body);
		if (!events.isArray()) {
			throw new IllegalStateException(month + " 학사일정이 목록이 아니다");
		}
		return events;
	}

	private void pause() {
		try {
			Thread.sleep(properties.delay());
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			throw new IllegalStateException("서버가 꺼져서 학사일정 모으기를 멈췄다", e);
		}
	}

}
