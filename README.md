# Thư mời điện tử Acta

Bản xem thử thư mời đại tiệc 7 năm. Chạy tại máy với Node.js:

```sh
npm start
```

Mở http://localhost:4178/thu-demo/. Tên Nguyễn Phương Duy và phần phản hồi hiện là dữ liệu xem thử; chưa có kết nối dữ liệu người nhận hoặc gửi phản hồi thật.

Thông tin sự kiện nằm tại `public/thu-demo/event.json`. Các công cụ xây dựng bản Maison trong `scripts/` cần các thư viện `@babel/parser`, `sharp` và `@napi-rs/canvas`; công cụ dựng video cần FFmpeg. Xem `docs/letter-experience-prototype.md` để biết chi tiết.
