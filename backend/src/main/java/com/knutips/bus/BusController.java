package com.knutips.bus;

import java.time.Instant;
import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/bus")
class BusController {

	private final BusService busService;

	BusController(BusService busService) {
		this.busService = busService;
	}

	// 읽지 못하면 503 을 준다. 화면은 시간표를 대신 보여 준다
	@GetMapping("/arrivals")
	List<BusArrival> arrivals() {
		return busService.arrivals(Instant.now())
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE));
	}

}
