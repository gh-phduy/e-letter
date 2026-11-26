(() => {
  'use strict';
  // Presentation fixtures only. Resolve the recipient through a server token
  // before integrating with a real shareholder campaign.
  const recipient = { name: 'Nguyễn Minh Anh' };
  document.querySelectorAll('[data-recipient]').forEach((node) => {
    node.textContent = recipient.name;
  });
  const form = document.getElementById('attendance-form');
  const nameField = document.getElementById('guest-name');
  const status = document.getElementById('attendance-status');
  nameField.value = recipient.name;
  nameField.addEventListener('input', () => nameField.setCustomValidity(''));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!nameField.value.trim()) {
      nameField.setCustomValidity('Vui lòng nhập họ và tên cổ đông.');
      nameField.reportValidity();
      return;
    }
    status.hidden = false;
    status.textContent =
      'Đã ghi nhận lựa chọn trên bản xem thử. Phản hồi chưa được gửi đến Ban tổ chức.';
    // No API call or persistence: the preview only demonstrates the form state.
  });
})();
