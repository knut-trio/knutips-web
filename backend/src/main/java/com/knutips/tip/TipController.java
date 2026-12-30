package com.knutips.tip;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/tips")
public class TipController {

	private final TipRepository tipRepository;

	public TipController(TipRepository tipRepository) {
		this.tipRepository = tipRepository;
	}

	@GetMapping
	public List<TipSummary> list() {
		return tipRepository.findAllByOrderByPosition().stream().map(TipSummary::from).toList();
	}

	@GetMapping("/{id}")
	public TipResponse get(@PathVariable String id) {
		return tipRepository.findById(id)
			.map(TipResponse::from)
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
	}

	public record TipSummary(String id, String categoryId, String categoryName, String topicName, String title) {

		static TipSummary from(Tip tip) {
			return new TipSummary(tip.getId(), tip.getCategoryId(), tip.getCategoryName(), tip.getTopicName(),
					tip.getTitle());
		}

	}

	public record TipResponse(String id, String categoryId, String categoryName, String topicName, String title,
			TipDetail detail) {

		static TipResponse from(Tip tip) {
			return new TipResponse(tip.getId(), tip.getCategoryId(), tip.getCategoryName(), tip.getTopicName(),
					tip.getTitle(), tip.getDetail());
		}

	}

}
