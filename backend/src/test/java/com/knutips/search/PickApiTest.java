package com.knutips.search;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.knutips.TestcontainersConfiguration;
import com.knutips.notice.Notice;
import com.knutips.notice.NoticeBoard;
import com.knutips.notice.NoticeRepository;

@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class PickApiTest {

	static final LocalDate TODAY = LocalDate.now(ZoneId.of("Asia/Seoul"));

	@Autowired
	NoticeRepository noticeRepository;

	@Autowired
	MockMvc mockMvc;

	@BeforeEach
	void reset() {
		noticeRepository.deleteAll();
	}

	@Test
	void 마감이_가까운_공지부터_세_개만_원문_링크와_함께_준다() throws Exception {
		save(1, "신청대상: 재학생", TODAY.plusDays(9));
		save(2, "신청대상: 재학생", TODAY);
		save(3, "신청대상: 재학생", TODAY.plusDays(3));
		save(4, "신청대상: 재학생", TODAY.plusDays(5));

		pick("{}").andExpect(status().isOk())
			.andExpect(jsonPath("$[*].id", contains("2", "3", "4")))
			.andExpect(jsonPath("$[0].type").value("NOTICE"))
			.andExpect(jsonPath("$[0].title").value("공지 2"))
			.andExpect(jsonPath("$[0].url")
				.value("https://www.ut.ac.kr/cop/bbs/BBSMSTR_000000000060/selectBoardArticle.do?nttId=2"))
			.andExpect(jsonPath("$[0].deadline").value(TODAY.toString()));
	}

	@Test
	void 마감이_지났거나_마감일을_모르거나_대상이_아니면_뺀다() throws Exception {
		save(1, "신청대상: 재학생", TODAY.minusDays(1));
		save(2, "신청대상: 재학생", null);
		save(3, "신청대상: 휴학생", TODAY.plusDays(1));
		save(4, "신청대상: 2학년 재학생", TODAY.plusDays(1));

		pick("{\"status\": \"ENROLLED\", \"grade\": 3}").andExpect(jsonPath("$", hasSize(0)));
		pick("{\"status\": \"ENROLLED\", \"grade\": 2}").andExpect(jsonPath("$[*].id", contains("4")));
	}

	@Test
	void 대상이_확인된_공지를_모르는_공지보다_앞에_둔다() throws Exception {
		save(1, "자세한 내용은 첨부파일 참고", TODAY.plusDays(1));
		save(2, "신청대상: 재학생", TODAY.plusDays(5));

		pick("{\"status\": \"ENROLLED\"}").andExpect(jsonPath("$[*].id", contains("2", "1")))
			.andExpect(jsonPath("$[*].targetUnknown", contains(false, true)));
	}

	@Test
	void 고른_관심사의_공지를_먼저_준다() throws Exception {
		save(1, "신청대상: 재학생", TODAY.plusDays(9));
		noticeRepository.save(new Notice(2, NoticeBoard.RECRUIT, "신입사원 모집", "취업팀", TODAY, null, null,
				"신청대상: 재학생\n신청기간: ~ " + TODAY.format(DateTimeFormatter.ofPattern("yyyy.MM.dd")), List.of()));

		pick("{}").andExpect(jsonPath("$[*].id", contains("2", "1")));
		pick("{\"interests\": [\"scholar\"]}").andExpect(jsonPath("$[*].id", contains("1", "2")));
	}

	@Test
	void 학과_공지는_그_학과_학생에게만_준다() throws Exception {
		noticeRepository.save(new Notice(1, NoticeBoard.DEPT_352, "졸업작품", "컴퓨터공학과", TODAY, null, null,
				"신청기간: ~ " + TODAY.format(DateTimeFormatter.ofPattern("yyyy.MM.dd")), List.of()));

		pick("{}").andExpect(jsonPath("$", hasSize(0)));
		pick("{\"department\": \"컴퓨터공학과\"}").andExpect(jsonPath("$[*].id", contains("1")));
	}

	@Test
	void 없는_학생_상태는_400이다() throws Exception {
		pick("{\"status\": \"NOBODY\"}").andExpect(status().isBadRequest());
	}

	private void save(long id, String target, LocalDate deadline) {
		String period = deadline == null ? ""
				: "\n신청기간: ~ " + deadline.format(DateTimeFormatter.ofPattern("yyyy.MM.dd"));
		noticeRepository.save(new Notice(id, NoticeBoard.SCHOLARSHIP, "공지 " + id, "장학팀", TODAY, null, null,
				target + period, List.of()));
	}

	private ResultActions pick(String student) throws Exception {
		return mockMvc.perform(post("/api/picks").contentType(MediaType.APPLICATION_JSON).content(student));
	}

}
