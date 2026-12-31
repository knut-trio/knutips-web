package com.knutips.friend;

import java.text.Normalizer;
import java.util.regex.Pattern;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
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

import com.knutips.friend.FriendService.Invite;
import com.knutips.friend.FriendService.Inviter;
import com.knutips.friend.FriendService.MyFriends;
import com.knutips.member.MemberService;

// 로그인하지 않았으면 401, 별명이 없으면 409, 없거나 시간이 지난 QR 이면 404 다.
// QR 에 든 값은 접속 기록에 남지 않도록 주소가 아니라 본문으로 받는다
@RestController
@RequestMapping("/api/friends")
class FriendController {

	private static final int MIN_NICKNAME_LENGTH = 2;

	private static final int MAX_NICKNAME_LENGTH = 10;

	// 글자, 숫자, 빈칸. 글자로 치지만 눈에 보이지 않는 한글 채움 문자는 뺀다
	private static final Pattern NICKNAME = Pattern.compile("[\\p{L}\\p{N} &&[^\\u115F\\u1160\\u3164\\uFFA0]]+");

	private final FriendService friendService;

	FriendController(FriendService friendService) {
		this.friendService = friendService;
	}

	@GetMapping
	ResponseEntity<MyFriends> read(@CookieValue(name = MemberService.COOKIE, required = false) String token) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(friendService.read(token));
	}

	@PutMapping("/me")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void changeProfile(@CookieValue(name = MemberService.COOKIE, required = false) String token,
			@RequestBody ProfileRequest request) {
		require(request.nickname() != null);
		// 아이폰과 맥은 한글을 자음과 모음으로 나눠 보내기도 한다
		String nickname = Normalizer.normalize(request.nickname(), Normalizer.Form.NFC).strip();
		int length = nickname.codePointCount(0, nickname.length());
		require(length >= MIN_NICKNAME_LENGTH && length <= MAX_NICKNAME_LENGTH && NICKNAME.matcher(nickname).matches());
		friendService.changeProfile(token, nickname, request.showDepartment());
	}

	@PostMapping("/invite")
	ResponseEntity<Invite> invite(@CookieValue(name = MemberService.COOKIE, required = false) String token) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(friendService.invite(token));
	}

	// 친구가 되기 전에 누구의 QR 인지 본다
	@PostMapping("/invite/look")
	ResponseEntity<Inviter> look(@CookieValue(name = MemberService.COOKIE, required = false) String token,
			@RequestBody CodeRequest request) {
		require(request.code() != null);
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(friendService.look(token, request.code()));
	}

	@PostMapping
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void add(@CookieValue(name = MemberService.COOKIE, required = false) String token, @RequestBody CodeRequest request) {
		require(request.code() != null);
		friendService.add(token, request.code());
	}

	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void remove(@CookieValue(name = MemberService.COOKIE, required = false) String token, @PathVariable Long id) {
		friendService.remove(token, id);
	}

	private static void require(boolean valid) {
		if (!valid) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
		}
	}

	record ProfileRequest(String nickname, boolean showDepartment) {
	}

	record CodeRequest(String code) {
	}

}
