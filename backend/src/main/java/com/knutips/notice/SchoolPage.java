package com.knutips.notice;

import java.time.LocalDate;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.MatchResult;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import org.jsoup.nodes.Node;
import org.jsoup.nodes.TextNode;
import org.jsoup.select.NodeVisitor;

// 학교 게시판 페이지에서 필요한 것만 읽는다. 학교 홈페이지 모양이 바뀌면 여기를 고친다
final class SchoolPage {

	private static final Pattern ID = Pattern.compile("nttId=(\\d+)");

	private static final Pattern DATE = Pattern.compile("\\d{4}-\\d{2}-\\d{2}");

	private SchoolPage() {
	}

	// 위에 고정된 글은 링크(a)에, 나머지 글은 숨은 칸(input)에 글 번호가 있다
	// 몇 년 전 글만 남은 학과 게시판이 많아서 since 보다 먼저 올라온 글은 뺀다
	static Set<Long> readIds(Document page, LocalDate since) {
		Set<Long> ids = new LinkedHashSet<>();
		boolean found = false;
		for (Element element : page.select(".list_subject a[href], .list_subject input[name=nttId]")) {
			Matcher id = ID.matcher(element.is("a") ? element.attr("href") : "nttId=" + element.val());
			if (id.find()) {
				found = true;
				if (!readPostedOn(element).isBefore(since)) {
					ids.add(Long.valueOf(id.group(1)));
				}
			}
		}
		if (!found) {
			throw new IllegalStateException("목록에서 글을 찾지 못했다. 학교 홈페이지 모양이 바뀌었는지 본다");
		}
		return ids;
	}

	// 글이 적은 게시판의 둘째 쪽은 표만 있고 줄이 없다
	static boolean isEmptyList(Document page) {
		return !page.select("tbody").isEmpty() && page.select("tbody tr").isEmpty();
	}

	private static LocalDate readPostedOn(Element element) {
		Element row = element.closest("tr");
		Matcher date = DATE.matcher(row == null ? "" : row.select("td.date").text());
		if (!date.find()) {
			throw new IllegalStateException("목록에서 등록일을 찾지 못했다. 학교 홈페이지 모양이 바뀌었는지 본다");
		}
		return LocalDate.parse(date.group());
	}

	static Notice readNotice(Document page, NoticeBoard board, long id) {
		List<LocalDate> period = readDates(page, "시행일");
		return new Notice(id, board, find(page, ".bbs_detail_tit h2").text(), find(page, ".bbs_detail_tit .part").text(),
				readDates(page, "등록일").stream()
					.findFirst()
					.orElseThrow(() -> new IllegalStateException("글에서 등록일을 찾지 못했다")),
				period.isEmpty() ? null : period.getFirst(), period.isEmpty() ? null : period.getLast(),
				readText(find(page, ".bbs-view-content")),
				page.select(".bbs_detail_file [id^=appopenName]").eachText());
	}

	private static Element find(Document page, String selector) {
		Element element = page.selectFirst(selector);
		if (element == null) {
			throw new IllegalStateException("글에서 " + selector + " 를 찾지 못했다. 학교 홈페이지 모양이 바뀌었는지 본다");
		}
		return element;
	}

	private static List<LocalDate> readDates(Document page, String name) {
		return DATE.matcher(page.select(".bbs_detail_tit .date:contains(" + name + ")").text())
			.results()
			.map(MatchResult::group)
			.map(LocalDate::parse)
			.toList();
	}

	// 문단과 줄바꿈은 줄로 나누고, 표의 칸은 띄어 쓴다
	private static String readText(Element content) {
		StringBuilder text = new StringBuilder();
		content.traverse(new NodeVisitor() {
			@Override
			public void head(Node node, int depth) {
				if (node instanceof TextNode textNode) {
					text.append(textNode.text());
				}
				else if (node instanceof Element element && startsNewLine(element)) {
					text.append('\n');
				}
			}

			@Override
			public void tail(Node node, int depth) {
				if (node instanceof Element element) {
					text.append(startsNewLine(element) ? "\n" : element.is("td, th") ? " " : "");
				}
			}
		});
		return text.toString()
			.replace('\u00a0', ' ')
			.lines()
			.map(line -> line.strip().replaceAll(" {2,}", " "))
			.filter(line -> !line.isEmpty())
			.collect(Collectors.joining("\n"));
	}

	private static boolean startsNewLine(Element element) {
		return element.is("br") || element.isBlock() && !element.is("td, th");
	}

}
