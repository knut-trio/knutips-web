package com.knutips.notice;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;

import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

class SchoolPageTest {

	@Test
	void 목록에서_글_번호를_겹치지_않게_읽는다() throws Exception {
		assertThat(SchoolPage.readIds(page("list.html"), LocalDate.of(2026, 12, 1))).containsExactly(101L, 102L);
	}

	@Test
	void 오래된_글은_빼고_모두_오래됐어도_고장으로_보지_않는다() throws Exception {
		assertThat(SchoolPage.readIds(page("list.html"), LocalDate.of(2026, 12, 2))).containsExactly(102L);
		assertThat(SchoolPage.readIds(page("list.html"), LocalDate.of(2027, 1, 1))).isEmpty();
	}

	@Test
	void 글이_없는_쪽과_모양이_바뀐_쪽을_구분한다() throws Exception {
		assertThat(SchoolPage.isEmptyList(page("empty-list.html"))).isTrue();
		assertThat(SchoolPage.isEmptyList(page("list.html"))).isFalse();
		assertThat(SchoolPage.isEmptyList(Jsoup.parse("<h1>점검 중</h1>"))).isFalse();
	}

	@Test
	void 상세에서_제목_부서_날짜_첨부를_읽는다() throws Exception {
		Notice notice = SchoolPage.readNotice(page("article.html"), NoticeBoard.ACADEMIC, 101);

		assertThat(notice.getId()).isEqualTo(101);
		assertThat(notice.getBoard()).isEqualTo(NoticeBoard.ACADEMIC);
		assertThat(notice.getTitle()).isEqualTo("조기졸업 & 신청 안내");
		assertThat(notice.getDepartment()).isEqualTo("학사관리과");
		assertThat(notice.getPostedOn()).isEqualTo(LocalDate.of(2026, 12, 21));
		assertThat(notice.getStartsOn()).isEqualTo(LocalDate.of(2027, 1, 25));
		assertThat(notice.getEndsOn()).isEqualTo(LocalDate.of(2027, 2, 5));
		assertThat(notice.getAttachments()).containsExactly("붙임1. 운영 계획.hwp", "붙임2. 졸업요건.hwp");
	}

	@Test
	void 본문은_줄을_살리고_빈_줄은_뺀다() throws Exception {
		assertThat(SchoolPage.readNotice(page("article.html"), NoticeBoard.ACADEMIC, 101).getContent())
			.isEqualTo("1. 신청 기간: 2027. 1. 25. ~ 2. 5.\n2. 신청 대상\n4학년 재학생\n학점 130\n평점 4.0");
	}

	@Test
	void 시행일이_없는_게시판은_비워_둔다() throws Exception {
		Document page = page("article.html");
		page.select("li.date").last().remove();

		Notice notice = SchoolPage.readNotice(page, NoticeBoard.SCHOLARSHIP, 101);

		assertThat(notice.getPostedOn()).isEqualTo(LocalDate.of(2026, 12, 21));
		assertThat(notice.getStartsOn()).isNull();
		assertThat(notice.getEndsOn()).isNull();
	}

	@Test
	void 모양이_바뀐_페이지는_읽지_않고_알린다() {
		Document changed = Jsoup.parse("<h1>점검 중</h1>");

		assertThatThrownBy(() -> SchoolPage.readIds(changed, LocalDate.MIN)).isInstanceOf(IllegalStateException.class);
		assertThatThrownBy(() -> SchoolPage.readNotice(changed, NoticeBoard.ACADEMIC, 101))
			.isInstanceOf(IllegalStateException.class);
	}

	static Document page(String name) throws IOException {
		return Jsoup.parse(new ClassPathResource("notice/" + name).getContentAsString(StandardCharsets.UTF_8));
	}

}
