package com.knutips.bus;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.stream.Stream;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClientResponseException;

import tools.jackson.databind.json.JsonMapper;

// 화면에 나오는 정류장의 도착 정보를 한꺼번에 읽어 잠깐 기억한다. 학생이 많아도 TAGO 에는 30초에 한 번만 묻는다
@Service
class BusService {

	// 인증키로 하루에 10,000번 물을 수 있다. 정류장 3곳을 30초마다 물으면 온종일 8,640번이다
	static final Duration KEEP = Duration.ofSeconds(30);

	private static final Logger log = LoggerFactory.getLogger(BusService.class);

	private final BusClient busClient;

	private final List<String> stopIds;

	private Instant readAt = Instant.MIN;

	// 읽지 못했으면 null 이다. 이때도 KEEP 동안은 다시 묻지 않는다
	private List<BusArrival> arrivals;

	BusService(BusClient busClient, JsonMapper jsonMapper) {
		this.busClient = busClient;
		this.stopIds = readStopIds(jsonMapper);
	}

	/**
	 * @return 오고 있는 버스. 인증키가 없거나 TAGO 에서 읽지 못했으면 비어 있다
	 */
	synchronized Optional<List<BusArrival>> arrivals(Instant now) {
		if (!busClient.hasKey()) {
			return Optional.empty();
		}
		if (!now.isBefore(readAt.plus(KEEP))) {
			arrivals = read();
			readAt = now;
		}
		if (arrivals == null) {
			return Optional.empty();
		}
		// 기억해 둔 동안 흐른 시간을 뺀다
		int passed = (int) Duration.between(readAt, now).toSeconds();
		return Optional.of(arrivals.stream()
			.map(bus -> new BusArrival(bus.stopId(), bus.routeId(), bus.number(), Math.max(0, bus.seconds() - passed),
					bus.stops()))
			.toList());
	}

	private List<BusArrival> read() {
		try {
			return stopIds.stream().flatMap(stopId -> busClient.arrivals(stopId).stream()).toList();
		}
		catch (RuntimeException e) {
			// 오류의 글에는 인증키가 든 주소가 있을 수 있어서 종류만 남긴다
			log.warn("버스 도착 정보를 읽지 못했다: {} {}", e.getClass().getSimpleName(),
					e instanceof RestClientResponseException response ? response.getStatusCode() : "");
			return null;
		}
	}

	private static List<String> readStopIds(JsonMapper jsonMapper) {
		try (InputStream file = new ClassPathResource("data/bus.json").getInputStream()) {
			Timetable timetable = jsonMapper.readValue(file, Timetable.class);
			return Stream.concat(timetable.out().stream(), timetable.in().stream()).map(Line::stopId).distinct().toList();
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	private record Timetable(List<Line> out, List<Line> in) {
	}

	private record Line(String stopId) {
	}

}
