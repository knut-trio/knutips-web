package com.knutips.chat;

import java.io.IOException;
import java.io.OutputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Map;
import java.util.function.Consumer;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;

import com.knutips.chat.ChatLimiter.LimitExceededException;
import com.knutips.chat.ChatLimiter.Ticket;
import com.knutips.chat.ChatService.Step;
import com.knutips.search.SearchController.SearchRequest;

import jakarta.servlet.http.HttpServletResponse;
import tools.jackson.databind.json.JsonMapper;

@RestController
@RequestMapping("/api/chat")
public class ChatController {

	private static final Logger log = LoggerFactory.getLogger(ChatController.class);

	// 화면이 기기마다 하나씩 만들어 보내는 이름. 누구인지는 알 수 없다
	private static final String DEVICE = "X-Device-Id";

	private static final String ADDRESS = "X-Forwarded-For";

	private static final int MAX_DEVICE_LENGTH = 64;

	private final ChatService chatService;

	private final ChatLimiter chatLimiter;

	private final JsonMapper jsonMapper;

	public ChatController(ChatService chatService, ChatLimiter chatLimiter, JsonMapper jsonMapper) {
		this.chatService = chatService;
		this.chatLimiter = chatLimiter;
		this.jsonMapper = jsonMapper;
	}

	@PostMapping
	public ChatAnswer chat(@RequestBody SearchRequest request, @RequestHeader(name = DEVICE, required = false) String device,
			@RequestHeader(name = ADDRESS, required = false) String address) {
		request.requireQuestion();
		Ticket ticket = enter(device, address);
		try {
			return answer(ticket, request, step -> {
			});
		}
		catch (RestClientException e) {
			throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "AI 에 연결하지 못했다", e);
		}
	}

	/**
	 * 답을 만드는 동안 지금 하는 일을 한 줄씩 보내고, 마지막 줄에 답을 보낸다. 중간에 실패하면 답 없이 끝난다.
	 * 답과 함께 오늘 더 물을 수 있는 횟수(left)를 준다.
	 */
	@PostMapping("/stream")
	public ResponseEntity<StreamingResponseBody> stream(@RequestBody SearchRequest request,
			@RequestHeader(name = DEVICE, required = false) String device,
			@RequestHeader(name = ADDRESS, required = false) String address, HttpServletResponse response) {
		request.requireQuestion();
		Ticket ticket = enter(device, address);
		StreamingResponseBody body = output -> {
			try {
				ChatAnswer answer = answer(ticket, request,
						step -> writeLine(output, response, Map.of("step", step)));
				writeLine(output, response, Map.of("answer", answer, "left", ticket.left()));
			}
			catch (RestClientException e) {
				log.warn("AI 에 연결하지 못했다", e);
			}
		};
		return ResponseEntity.ok()
			.contentType(MediaType.APPLICATION_NDJSON)
			// nginx 가 모아 두지 않고 바로 넘기게 한다
			.header("X-Accel-Buffering", "no")
			.body(body);
	}

	// 화면이 까닭에 맞는 안내를 보여 주게, 어떤 한도인지 알려 준다
	@ExceptionHandler
	ResponseEntity<Map<String, Object>> limitExceeded(LimitExceededException e) {
		return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).body(Map.of("limit", e.limit(), "value", e.value()));
	}

	private Ticket enter(String device, String address) {
		if (device != null && device.length() > MAX_DEVICE_LENGTH) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
		}
		// 여러 개면 맨 뒤가 우리 쪽 서버가 직접 본 주소다. 앞의 것은 보낸 사람이 지어낼 수 있다
		String last = address == null ? null : address.substring(address.lastIndexOf(',') + 1).strip();
		return chatLimiter.enter(device, last, Instant.now());
	}

	private ChatAnswer answer(Ticket ticket, SearchRequest request, Consumer<Step> onStep) {
		return chatLimiter.run(ticket, () -> chatService.answer(request.question(), request.previous(), request.student(),
				request.interests(), LocalDate.now(ZoneId.of("Asia/Seoul")), onStep));
	}

	private void writeLine(OutputStream output, HttpServletResponse response, Object line) {
		try {
			output.write((jsonMapper.writeValueAsString(line) + "\n").getBytes(StandardCharsets.UTF_8));
			// output.flush() 는 Spring 이 무시한다. 응답에 직접 말해야 바로 나간다
			response.flushBuffer();
		}
		catch (IOException e) {
			// 학생이 화면을 닫았다. 남은 일도 하지 않는다
			throw new UncheckedIOException(e);
		}
	}

}
