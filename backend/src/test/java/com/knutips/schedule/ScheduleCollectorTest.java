package com.knutips.schedule;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import com.knutips.TestcontainersConfiguration;
import com.knutips.notice.NoticeProperties;
import com.sun.net.httpserver.HttpServer;

import tools.jackson.databind.json.JsonMapper;

// 학교 홈페이지 대신 이 컴퓨터에 작은 서버를 켜고 모은다. 시험이 학교 서버에 요청하지 않는다
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class ScheduleCollectorTest {

	static final LocalDate TODAY = LocalDate.now(ZoneId.of("Asia/Seoul"));

	static final YearMonth THIS_MONTH = YearMonth.from(TODAY);

	static final Map<String, String> months = new ConcurrentHashMap<>();

	static final List<String> requests = new CopyOnWriteArrayList<>();

	static final HttpServer school = startSchool();

	@Autowired
	ScheduleCollector collector;

	@Autowired
	SchoolEventRepository schoolEventRepository;

	@Autowired
	NoticeProperties properties;

	@Autowired
	JsonMapper jsonMapper;

	@Autowired
	TransactionTemplate transaction;

	@Autowired
	MockMvc mockMvc;

	@DynamicPropertySource
	static void properties(DynamicPropertyRegistry registry) {
		registry.add("knutips.notices.base-url", () -> "http://localhost:" + school.getAddress().getPort());
		registry.add("knutips.notices.delay", () -> "0s");
	}

	@BeforeEach
	void reset() {
		schoolEventRepository.deleteAll();
		months.clear();
		requests.clear();
	}

	@AfterAll
	static void stop() {
		school.stop(0);
	}

	@Test
	void 일_년_치를_모아_끝나지_않은_것만_시작하는_순서로_준다() throws Exception {
		String exam = event(3, " 기말고사기간 ", TODAY.minusDays(1), TODAY);
		String wrongEnd = event(4, "설 연휴", TODAY.plusDays(40), TODAY.plusDays(10));
		months.put(THIS_MONTH.toString(), "[" + event(1, "지난 일정", TODAY.minusDays(3), TODAY.minusDays(1)) + "," + exam + "]");
		// 두 달에 걸친 일정은 다음 달에도 나온다
		months.put(THIS_MONTH.plusMonths(1).toString(), "[" + wrongEnd + "," + exam + "]");
		months.put(THIS_MONTH.plusMonths(12).toString(), "[" + event(2, "개강", TODAY.plusDays(5), TODAY.plusDays(5)) + "]");

		collector.collect();

		assertThat(requests).hasSize(13).startsWith(THIS_MONTH.toString()).endsWith(THIS_MONTH.plusMonths(12).toString());
		mockMvc.perform(get("/api/schedule"))
			.andExpect(jsonPath("$[*].name", contains("기말고사기간", "개강", "설 연휴")))
			.andExpect(jsonPath("$[0].endsOn").value(TODAY.toString()))
			.andExpect(jsonPath("$[2].startsOn").value(TODAY.plusDays(40).toString()))
			.andExpect(jsonPath("$[2].endsOn").value(TODAY.plusDays(40).toString()));
	}

	@Test
	void 학교가_지우거나_옮긴_일정은_바뀐다() {
		months.put(THIS_MONTH.toString(), "[" + event(1, "개강", TODAY, TODAY) + "," + event(2, "보강", TODAY, TODAY) + "]");
		collector.collect();
		months.put(THIS_MONTH.toString(), "[" + event(1, "개강", TODAY.plusDays(7), TODAY.plusDays(7)) + "]");
		collector.collect();

		assertThat(schoolEventRepository.findAll()).singleElement()
			.extracting(SchoolEvent::getStartsOn)
			.isEqualTo(TODAY.plusDays(7));
	}

	@Test
	void 한_달이라도_못_읽거나_모두_비면_있던_일정을_그대로_둔다() {
		months.put(THIS_MONTH.toString(), "[" + event(1, "개강", TODAY, TODAY) + "]");
		collector.collect();

		months.put(THIS_MONTH.toString(), "[" + event(2, "종강", TODAY, TODAY) + "]");
		for (String broken : List.of("<html>점검 중</html>", "{}", "[{\"cntNo\": 9, \"subject\": \"날짜 없음\"}]")) {
			months.put(THIS_MONTH.plusMonths(3).toString(), broken);
			collector.collect();
		}
		months.clear();
		collector.collect();

		assertThat(schoolEventRepository.findAll()).singleElement().extracting(SchoolEvent::getName).isEqualTo("개강");
	}

	@Test
	void 모으기를_켠_서버는_비어_있을_때만_켜면서_한_번_모은다() {
		months.put(THIS_MONTH.toString(), "[" + event(1, "개강", TODAY, TODAY) + "]");
		collector.collectFirst();
		assertThat(requests).isEmpty();

		ScheduleCollector server = new ScheduleCollector(schoolEventRepository, properties, jsonMapper, transaction, "0 0 8 * * *");
		server.collectFirst();
		server.collectFirst();
		assertThat(requests).hasSize(13);
		assertThat(schoolEventRepository.count()).isEqualTo(1);
	}

	private static String event(int id, String name, LocalDate startsOn, LocalDate endsOn) {
		return """
				{"startDate":"%s","endDate":"%s","contents":null,"cntNo":%d,"subject":"%s"}""".formatted(startsOn, endsOn, id, name);
	}

	private static HttpServer startSchool() {
		try {
			HttpServer server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
			server.createContext("/prog/schedule/kor/1/schedule.do", exchange -> {
				String month = exchange.getRequestURI().getQuery().replace("rdate=", "");
				requests.add(month);
				byte[] body = months.getOrDefault(month, "[]").getBytes(StandardCharsets.UTF_8);
				// 학교 서버도 JSON 을 text/html 로 준다
				exchange.getResponseHeaders().add("Content-Type", "text/html;charset=UTF-8");
				exchange.sendResponseHeaders(200, body.length);
				exchange.getResponseBody().write(body);
				exchange.close();
			});
			server.start();
			return server;
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

}
