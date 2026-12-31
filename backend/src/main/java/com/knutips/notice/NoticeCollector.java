package com.knutips.notice;

import java.io.IOException;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.LinkedHashSet;
import java.util.Set;

import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

// 학교 게시판에서 아직 없는 공지만 하나씩 천천히 가져온다
@Component
public class NoticeCollector {

	private static final Logger log = LoggerFactory.getLogger(NoticeCollector.class);

	// 자바 프로그램의 기본 이름. 학교 서버는 이름에 collector 가 있으면 연결을 끊는다
	private static final String USER_AGENT = "Java-http-client/" + Runtime.version().feature();

	private static final int TIMEOUT_MILLIS = 20_000;

	// 본문에 그림이 통째로 들어 있는 글도 끝까지 읽는다
	private static final int MAX_PAGE_BYTES = 20 * 1024 * 1024;

	private final NoticeRepository noticeRepository;

	private final NoticeProperties properties;

	public NoticeCollector(NoticeRepository noticeRepository, NoticeProperties properties) {
		this.noticeRepository = noticeRepository;
		this.properties = properties;
	}

	// 기본은 꺼져 있다. 학교 서버에서만 NOTICE_CRON 으로 켠다
	@Scheduled(cron = "${knutips.notices.cron}", zone = "Asia/Seoul")
	public void collect() {
		for (NoticeBoard board : NoticeBoard.values()) {
			try {
				collect(board);
			}
			catch (IOException | RuntimeException e) {
				log.error("{} 게시판을 읽지 못했다", board, e);
			}
		}
	}

	private void collect(NoticeBoard board) throws IOException {
		LocalDate since = LocalDate.now(ZoneId.of("Asia/Seoul")).minusYears(1);
		Set<Long> ids = new LinkedHashSet<>();
		for (int page = 1; page <= properties.pages(); page++) {
			Document list = open(board.listPath(page));
			if (page > 1 && SchoolPage.isEmptyList(list)) {
				break;
			}
			ids.addAll(SchoolPage.readIds(list, since));
		}

		int saved = 0;
		for (long id : ids) {
			if (noticeRepository.existsById(id)) {
				continue;
			}
			// 글 하나가 이상해도 나머지는 계속 모은다. 못 읽은 글은 다음에 다시 연다
			try {
				noticeRepository.save(SchoolPage.readNotice(open(board.noticePath(id)), board, id));
				saved++;
			}
			catch (IOException | RuntimeException e) {
				log.error("{} 게시판의 {}번 글을 읽지 못했다", board, id, e);
			}
		}
		log.info("{} 게시판: 글 {}개를 보고 새 글 {}개를 저장했다", board, ids.size(), saved);
	}

	private Document open(String path) throws IOException {
		pause();
		return Jsoup.connect(properties.baseUrl() + path)
			.userAgent(USER_AGENT)
			.timeout(TIMEOUT_MILLIS)
			.maxBodySize(MAX_PAGE_BYTES)
			.get();
	}

	private void pause() {
		try {
			Thread.sleep(properties.delay());
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			throw new IllegalStateException("서버가 꺼져서 공지 모으기를 멈췄다", e);
		}
	}

}
