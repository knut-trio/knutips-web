package com.knutips.schedule;

import java.time.LocalDate;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;

@Entity
class SchoolEvent {

	@Id
	private Long id;

	private String name;

	private LocalDate startsOn;

	private LocalDate endsOn;

	protected SchoolEvent() {
	}

	// 학교가 끝나는 날을 시작하는 날보다 앞으로 잘못 적을 때가 있다. 그러면 하루짜리로 본다
	SchoolEvent(long id, String name, LocalDate startsOn, LocalDate endsOn) {
		this.id = id;
		this.name = name;
		this.startsOn = startsOn;
		this.endsOn = endsOn.isBefore(startsOn) ? startsOn : endsOn;
	}

	String getName() {
		return name;
	}

	LocalDate getStartsOn() {
		return startsOn;
	}

	LocalDate getEndsOn() {
		return endsOn;
	}

}
