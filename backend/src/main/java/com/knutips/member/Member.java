package com.knutips.member;

import java.time.Instant;
import java.util.List;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import com.knutips.notice.StudentStatus;
import com.knutips.search.Student;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;

@Entity
public class Member {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	private String googleSub;

	@Enumerated(EnumType.STRING)
	@Column(columnDefinition = "varchar(20)")
	private StudentStatus status;

	private Integer grade;

	private String department;

	private Integer entryYear;

	@JdbcTypeCode(SqlTypes.JSON)
	private List<String> interests;

	private Instant joinedAt;

	protected Member() {
	}

	public Long getId() {
		return id;
	}

	public Student getStudent() {
		return new Student(status, grade, department, entryYear);
	}

	public List<String> getInterests() {
		return interests;
	}

	public void changeStudent(Student student) {
		this.status = student.status();
		this.grade = student.grade();
		this.department = student.department();
		this.entryYear = student.entryYear();
	}

	public void changeInterests(List<String> interests) {
		this.interests = interests;
	}

}
