package com.knutips.schedule;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class ScheduleController {

	private final SchoolEventRepository schoolEventRepository;

	ScheduleController(SchoolEventRepository schoolEventRepository) {
		this.schoolEventRepository = schoolEventRepository;
	}

	// 아직 끝나지 않은 학사일정. 먼저 시작하는 것부터
	@GetMapping("/api/schedule")
	List<EventResponse> list() {
		return schoolEventRepository
			.findByEndsOnGreaterThanEqualOrderByStartsOnAscIdAsc(LocalDate.now(ZoneId.of("Asia/Seoul")))
			.stream()
			.map(event -> new EventResponse(event.getName(), event.getStartsOn(), event.getEndsOn()))
			.toList();
	}

	record EventResponse(String name, LocalDate startsOn, LocalDate endsOn) {
	}

}
