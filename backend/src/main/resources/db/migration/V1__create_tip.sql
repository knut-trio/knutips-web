create table tip (
    id            varchar(50)  not null primary key comment '카드 이름. 예: facility-01',
    position      int          not null comment '화면에 나오는 순서',
    category_id   varchar(50)  not null,
    category_name varchar(50)  not null,
    topic_name    varchar(100) null comment '소분류가 없는 대분류는 비어 있다',
    title         varchar(200) not null,
    detail        json         not null comment 'tips.json 의 상세 내용'
);
