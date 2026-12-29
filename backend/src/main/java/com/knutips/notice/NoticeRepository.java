package com.knutips.notice;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface NoticeRepository extends JpaRepository<Notice, Long> {

	List<Notice> findTop100ByOrderByPostedOnDescIdDesc();

	List<Notice> findTop100ByBoardOrderByPostedOnDescIdDesc(NoticeBoard board);

}
