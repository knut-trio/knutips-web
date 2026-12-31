create table school_event (
    id        bigint       not null primary key comment '학교 학사일정의 번호(cntNo)',
    name      varchar(200) not null,
    starts_on date         not null,
    ends_on   date         not null comment '하루짜리면 starts_on 과 같다'
);
