package com.knutips.bus;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import com.sun.net.httpserver.HttpServer;

import tools.jackson.databind.json.JsonMapper;

// TAGO 대신 이 컴퓨터에 작은 서버를 켜고 읽는다. 시험이 TAGO 에 요청하지 않는다
class BusServiceTest {

	static final String SCHOOL = "272043072";

	static final String TERMINAL = "272062029";

	static final Instant NOW = Instant.parse("2026-12-30T08:00:00Z");

	final List<String> requests = new CopyOnWriteArrayList<>();

	// 정류장마다 줄 items. 없는 정류장에는 오는 버스가 없다
	final Map<String, String> items = new ConcurrentHashMap<>();

	volatile String resultCode = "00";

	volatile int status = 200;

	HttpServer tago;

	@BeforeEach
	void start() throws IOException {
		tago = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
		tago.createContext("/ArvlInfo/GetSttnAcctoArvlPrearngeInfoList", exchange -> {
			String query = exchange.getRequestURI().getRawQuery();
			requests.add(query);
			String stop = query.replaceFirst(".*nodeId=CHB(\\d+).*", "$1");
			byte[] body = """
					{"response":{"header":{"resultCode":"%s"},"body":{"items":%s}}}"""
				.formatted(resultCode, items.getOrDefault(stop, "\"\""))
				.getBytes(StandardCharsets.UTF_8);
			exchange.sendResponseHeaders(status, body.length);
			exchange.getResponseBody().write(body);
			exchange.close();
		});
		tago.start();
	}

	@AfterEach
	void stop() {
		tago.stop(0);
	}

	@Test
	void 화면에_나오는_정류장으로_오는_버스를_읽는다() {
		items.put(SCHOOL, "{\"item\":[" + bus("172", "272000113", 156, 3) + "," + bus("111", "272000775", 1054, 16) + "]}");
		// 한 대면 목록이 아니다
		items.put(TERMINAL, "{\"item\":" + bus("159", "272000628", 30, 1) + "}");

		assertThat(service("key").arrivals(NOW)).hasValueSatisfying(arrivals -> assertThat(arrivals)
			.containsExactlyInAnyOrder(new BusArrival(SCHOOL, "272000113", "172", 156, 3),
					new BusArrival(SCHOOL, "272000775", "111", 1054, 16),
					new BusArrival(TERMINAL, "272000628", "159", 30, 1)));
		assertThat(requests).hasSize(3).allMatch(query -> query.contains("serviceKey=key") && query.contains("cityCode=33020"));
	}

	@Test
	void 잠깐은_다시_묻지_않고_흐른_시간만_뺀다() {
		items.put(SCHOOL, "{\"item\":" + bus("172", "272000113", 20, 1) + "}");
		BusService service = service("key");

		service.arrivals(NOW);
		assertThat(service.arrivals(NOW.plusSeconds(12)).orElseThrow()).extracting(BusArrival::seconds).containsExactly(8);
		assertThat(service.arrivals(NOW.plusSeconds(29)).orElseThrow()).extracting(BusArrival::seconds).containsExactly(0);
		assertThat(requests).hasSize(3);

		service.arrivals(NOW.plusSeconds(30));
		assertThat(requests).hasSize(6);
	}

	@Test
	void 읽지_못하면_비워_두고_나중에_다시_묻는다() {
		BusService service = service("key");

		status = 500;
		assertThat(service.arrivals(NOW)).isEmpty();
		assertThat(service.arrivals(NOW.plusSeconds(10))).isEmpty();
		assertThat(requests).hasSize(1);

		status = 200;
		resultCode = "22"; // 하루 횟수를 넘었다
		assertThat(service.arrivals(NOW.plusSeconds(30))).isEmpty();

		resultCode = "00";
		assertThat(service.arrivals(NOW.plusSeconds(60))).hasValue(List.of());
	}

	@Test
	void 인증키가_없으면_묻지_않고_503_을_준다() throws Exception {
		MockMvc mockMvc = MockMvcBuilders.standaloneSetup(new BusController(service(""))).build();

		mockMvc.perform(get("/api/bus/arrivals")).andExpect(status().isServiceUnavailable());
		assertThat(requests).isEmpty();
	}

	@Test
	void 도착_정보를_주소로_준다() throws Exception {
		items.put(SCHOOL, "{\"item\":" + bus("172", "272000113", 156, 3) + "}");
		MockMvc mockMvc = MockMvcBuilders.standaloneSetup(new BusController(service("key"))).build();

		mockMvc.perform(get("/api/bus/arrivals"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$[0].stopId").value(SCHOOL))
			.andExpect(jsonPath("$[0].routeId").value("272000113"))
			.andExpect(jsonPath("$[0].number").value("172"))
			.andExpect(jsonPath("$[0].stops").value(3));
	}

	private BusService service(String key) {
		JsonMapper jsonMapper = new JsonMapper();
		BusProperties properties = new BusProperties("http://localhost:" + tago.getAddress().getPort(), key);
		return new BusService(new BusClient(properties, jsonMapper), jsonMapper);
	}

	// TAGO 는 숫자도 글자로 준다
	private static String bus(String number, String routeId, int seconds, int stops) {
		return """
				{"nodeid":"CHB%s","routeid":"CHB%s","routeno":"%s","arrtime":"%d","arrprevstationcnt":"%d"}"""
			.formatted(SCHOOL, routeId, number, seconds, stops);
	}

}
