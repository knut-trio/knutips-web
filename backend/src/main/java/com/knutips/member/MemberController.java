package com.knutips.member;

import java.time.Duration;
import java.time.Instant;
import java.time.Year;
import java.util.List;
import java.util.regex.Pattern;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.knutips.member.MemberService.MyInfo;
import com.knutips.search.Student;

import tools.jackson.databind.JsonNode;

// 로그인하지 않았으면 모두 401 이다
@RestController
@RequestMapping("/api")
class MemberController {

	private static final String COOKIE = MemberService.COOKIE;

	private static final int MAX_DEPARTMENT_LENGTH = 30;

	private static final int MAX_GRADE = 6;

	private static final int MIN_ENTRY_YEAR = 1950;

	private static final int MAX_INTERESTS = 50;

	private static final int MAX_INTEREST_LENGTH = 30;

	// 아무 이름이나 저장하지 못하게 한다
	private static final Pattern DATA_NAME = Pattern.compile("village|readMail|seenPicks|chat\\.[a-z0-9]{1,20}");

	// 대화 하나에 질문이 50개까지 있다
	private static final int MAX_DATA_LENGTH = 300_000;

	private final GoogleLogin googleLogin;

	private final MemberService memberService;

	MemberController(GoogleLogin googleLogin, MemberService memberService) {
		this.googleLogin = googleLogin;
		this.memberService = memberService;
	}

	/**
	 * 구글 로그인 버튼이 준 credential 을 받아 쿠키를 주고, 내 정보를 돌려준다
	 */
	@PostMapping("/login")
	ResponseEntity<MyInfo> login(@RequestBody LoginRequest request) {
		if (request.credential() == null || request.credential().isBlank()) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
		}
		String token = memberService.login(googleLogin.verify(request.credential()), Instant.now());
		return ResponseEntity.ok()
			.header(HttpHeaders.SET_COOKIE, cookie(token, MemberService.LOGIN_PERIOD))
			.cacheControl(CacheControl.noStore())
			.body(memberService.read(token));
	}

	@DeleteMapping("/login")
	ResponseEntity<Void> logout(@CookieValue(name = COOKIE, required = false) String token) {
		memberService.logout(token);
		return forgetLogin();
	}

	@GetMapping("/me")
	ResponseEntity<MyInfo> me(@CookieValue(name = COOKIE, required = false) String token) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(memberService.read(token));
	}

	@PutMapping("/me/student")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void changeStudent(@CookieValue(name = COOKIE, required = false) String token, @RequestBody Student student) {
		require(student.department() == null || student.department().length() <= MAX_DEPARTMENT_LENGTH);
		require(student.grade() == null || (student.grade() >= 1 && student.grade() <= MAX_GRADE));
		// 새 학기 전에는 내년 신입생도 들어온다
		require(student.entryYear() == null
				|| (student.entryYear() >= MIN_ENTRY_YEAR && student.entryYear() <= Year.now().getValue() + 1));
		memberService.changeStudent(token, student);
	}

	@PutMapping("/me/interests")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void changeInterests(@CookieValue(name = COOKIE, required = false) String token,
			@RequestBody List<String> interests) {
		require(interests.size() <= MAX_INTERESTS
				&& interests.stream().allMatch(id -> id != null && !id.isBlank() && id.length() <= MAX_INTEREST_LENGTH));
		memberService.changeInterests(token, interests.stream().distinct().toList());
	}

	@PutMapping("/me/saved-tips/{tipId}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void saveTip(@CookieValue(name = COOKIE, required = false) String token, @PathVariable String tipId) {
		memberService.saveTip(token, tipId);
	}

	@DeleteMapping("/me/saved-tips/{tipId}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void removeTip(@CookieValue(name = COOKIE, required = false) String token, @PathVariable String tipId) {
		memberService.removeTip(token, tipId);
	}

	@PutMapping("/me/data/{name}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void saveData(@CookieValue(name = COOKIE, required = false) String token, @PathVariable String name,
			@RequestBody JsonNode value) {
		require(DATA_NAME.matcher(name).matches() && value.toString().length() <= MAX_DATA_LENGTH);
		memberService.saveData(token, name, value);
	}

	@DeleteMapping("/me/data/{name}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void removeData(@CookieValue(name = COOKIE, required = false) String token, @PathVariable String name) {
		memberService.removeData(token, name);
	}

	// 탈퇴. DB 에 있는 내 정보를 모두 지우고, 다른 기기에서도 로그아웃된다
	@DeleteMapping("/me")
	ResponseEntity<Void> leave(@CookieValue(name = COOKIE, required = false) String token) {
		memberService.leave(token);
		return forgetLogin();
	}

	private static void require(boolean valid) {
		if (!valid) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
		}
	}

	private static ResponseEntity<Void> forgetLogin() {
		return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, cookie("", Duration.ZERO)).build();
	}

	// 화면 코드가 읽지 못하고(httpOnly), 다른 사이트에서 보낸 요청에는 붙지 않는다(sameSite)
	private static String cookie(String token, Duration period) {
		return ResponseCookie.from(COOKIE, token)
			.httpOnly(true)
			.secure(true)
			.sameSite("Strict")
			.path("/api")
			.maxAge(period)
			.build()
			.toString();
	}

	record LoginRequest(String credential) {
	}

}
