package com.knutips.schedule;

import java.time.LocalDate;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

interface SchoolEventRepository extends JpaRepository<SchoolEvent, Long> {

	List<SchoolEvent> findByEndsOnGreaterThanEqualOrderByStartsOnAscIdAsc(LocalDate today);

}
