package com.knutips.search;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;

import com.knutips.notice.StudentStatus;

// 질문과 학생 정보가 주소에 남지 않게 POST 로 받는다
@RestController
@RequestMapping("/api/search")
public class SearchController {

	private static final int MAX_QUESTION_LENGTH = 200;

	private static final int MAX_DEPARTMENT_LENGTH = 30;

	private final SearchService searchService;

	public SearchController(SearchService searchService) {
		this.searchService = searchService;
	}

	@PostMapping
	public List<SearchResult> search(@RequestBody SearchRequest request) {
		request.requireQuestion();
		try {
			return searchService
				.search(request.question(), request.student(), LocalDate.now(ZoneId.of("Asia/Seoul")))
				.stream()
				.map(SearchService.Found::result)
				.toList();
		}
		catch (RestClientException e) {
			throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "AI 에 연결하지 못했다", e);
		}
	}

	public record SearchRequest(String question, StudentStatus status, Integer grade, String department,
			Integer entryYear) {

		public void requireQuestion() {
			if (question == null || question.isBlank() || question.length() > MAX_QUESTION_LENGTH
					|| (department != null && department.length() > MAX_DEPARTMENT_LENGTH)) {
				throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
			}
		}

		public Student student() {
			return new Student(status, grade, department, entryYear);
		}

	}

}
