package com.knutips.bus;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

// 국토교통부 버스 정보(TAGO)에서 정류장으로 오는 버스를 읽는다
@Component
@EnableConfigurationProperties(BusProperties.class)
class BusClient {

	private static final Duration TIMEOUT = Duration.ofSeconds(5);

	private static final String CHUNGJU = "33020";

	// 충주의 정류장과 노선 번호 앞에 붙는 글자. 시 버스정보시스템과 bus.json 에는 없다
	private static final String PREFIX = "CHB";

	private final RestClient restClient;

	private final BusProperties properties;

	private final JsonMapper jsonMapper;

	BusClient(BusProperties properties, JsonMapper jsonMapper) {
		JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory();
		requestFactory.setReadTimeout(TIMEOUT);
		this.restClient = RestClient.builder().baseUrl(properties.baseUrl()).requestFactory(requestFactory).build();
		this.properties = properties;
		this.jsonMapper = jsonMapper;
	}

	boolean hasKey() {
		return !properties.key().isBlank();
	}

	List<BusArrival> arrivals(String stopId) {
		String body = restClient.get()
			.uri(uri -> uri.path("/ArvlInfo/GetSttnAcctoArvlPrearngeInfoList")
				.queryParam("serviceKey", "{key}")
				.queryParam("_type", "json")
				.queryParam("numOfRows", 100)
				.queryParam("cityCode", CHUNGJU)
				.queryParam("nodeId", PREFIX + stopId)
				.build(properties.key()))
			.retrieve()
			.body(String.class);
		JsonNode response = jsonMapper.readTree(body).path("response");
		// 실패해도 200 으로 답할 때가 있다
		String code = response.path("header").path("resultCode").asString("");
		if (!code.equals("00")) {
			throw new IllegalStateException("TAGO 결과 코드 " + code);
		}
		// 오는 버스가 없으면 items 가 빈 글자이고, 한 대면 item 이 목록이 아니다
		JsonNode item = response.path("body").path("items").path("item");
		List<BusArrival> arrivals = new ArrayList<>();
		for (JsonNode bus : item.isObject() ? List.of(item) : item) {
			arrivals.add(new BusArrival(stopId, bus.path("routeid").asString("").replaceFirst("^" + PREFIX, ""),
					bus.path("routeno").asString(""), bus.path("arrtime").asInt(), bus.path("arrprevstationcnt").asInt()));
		}
		return arrivals;
	}

}
