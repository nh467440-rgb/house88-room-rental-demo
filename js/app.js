(() => {
  const DATA = window.HOUSE88_MOCK;
  const KEYS = {
    ROOMS: 'house88_demo_rooms',
    FAVS: 'house88_demo_favs',
    BOOKINGS: 'house88_demo_bookings',
    INVOICES: 'house88_demo_invoices',
    REPAIRS: 'house88_demo_repairs',
  };

  const readStore = (key, fallback) => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  };

  const writeStore = (key, val) => {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {}
  };

  let rooms = readStore(KEYS.ROOMS, DATA.rooms);
  let favIds = readStore(KEYS.FAVS, [1]);
  let bookings = readStore(KEYS.BOOKINGS, DATA.initialBookings);
  let invoices = readStore(KEYS.INVOICES, DATA.initialInvoices);
  let repairs = readStore(KEYS.REPAIRS, DATA.initialRepairs);

  let activeView = 'home';
  let activeCategoryId = 'all';
  let activeRoomId = rooms[0]?.id || 1;
  let tenantTab = 'room';
  let adminTab = 'overview';

  const fmtVnd = (n) => Number(n || 0).toLocaleString('vi-VN') + 'đ';

  const calcInvoiceTotal = (inv) => {
    const dien = Math.max(0, inv.chiSoDienMoi - inv.chiSoDienCu) * inv.donGiaDien;
    const nuoc = Math.max(0, inv.chiSoNuocMoi - inv.chiSoNuocCu) * inv.donGiaNuoc;
    return inv.tienPhong + dien + nuoc + (inv.phiDichVu || 0);
  };

  const showToast = (msg) => {
    const el = document.getElementById('toastBanner');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-visible');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove('is-visible'), 2600);
  };

  const setView = (viewName) => {
    activeView = viewName;
    document.querySelectorAll('.demo-view').forEach((v) => {
      v.classList.toggle('is-active', v.dataset.view === viewName);
    });
    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.nav === viewName);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (viewName === 'favorites') renderFavorites();
    if (viewName === 'tenant') renderTenantPortal();
    if (viewName === 'admin') renderAdminPortal();
    if (viewName === 'details') renderRoomDetails(activeRoomId);
  };

  const updateFavBadge = () => {
    const el = document.getElementById('favCountBadge');
    if (el) el.textContent = favIds.length;
  };

  const toggleFav = (roomId, ev) => {
    if (ev) {
      ev.preventDefault();
      ev.stopPropagation();
    }
    const id = Number(roomId);
    if (favIds.includes(id)) {
      favIds = favIds.filter((x) => x !== id);
      showToast('Đã bỏ phòng khỏi danh sách yêu thích.');
    } else {
      favIds = [...favIds, id];
      showToast('Đã lưu phòng vào danh sách yêu thích!');
    }
    writeStore(KEYS.FAVS, favIds);
    updateFavBadge();
    renderRoomsGrid(getFilteredRooms());
    if (activeView === 'favorites') renderFavorites();
    if (activeView === 'details') renderRoomDetails(activeRoomId);
  };

  const buildRoomCardHtml = (room) => {
    const isFav = favIds.includes(room.id);
    const isAvail = room.trangThai === 'ConTrong';
    const img = room.images[0] || 'images/Tro.png';
    return `
      <div class="room-card" data-open-room="${room.id}">
        <div class="room-card__image">
          <img src="${img}" alt="${room.tieuDe}" loading="lazy" />
          <span class="room-badge-status ${isAvail ? 'room-badge-status--available' : 'room-badge-status--rented'}">
            <i class="fas ${isAvail ? 'fa-circle-check' : 'fa-lock'}"></i>
            ${isAvail ? 'Còn trống' : 'Đã thuê'}
          </span>
          <button type="button" class="room-card__fav-btn ${isFav ? 'is-fav' : ''}" data-fav-room="${room.id}" title="Lưu yêu thích">
            <i class="${isFav ? 'fas' : 'far'} fa-heart"></i>
          </button>
        </div>
        <div class="room-card__body">
          <div class="room-card__price">
            ${Number(room.gia).toLocaleString('vi-VN')}
            <span>VNĐ/tháng</span>
          </div>
          <h3>${room.tieuDe}</h3>
          <div class="room-card__meta-row">
            <span><i class="fas fa-ruler-combined"></i>${room.dienTich} m²</span>
            <span><i class="fas fa-tag"></i>${room.categoryName}</span>
          </div>
          <p class="room-card__address">
            <i class="fas fa-map-marker-alt"></i>${room.diaChi}
          </p>
        </div>
        <div class="room-card__footer">
          <span>Xem chi tiết (${room.maPhong})</span>
          <i class="fas fa-arrow-right"></i>
        </div>
      </div>
    `;
  };

  const getFilteredRooms = () => {
    const khuVuc = (document.getElementById('filterKhuVuc')?.value || '').trim().toLowerCase();
    const catSelect = document.getElementById('filterCategory')?.value || '';
    const giaRange = document.getElementById('filterGia')?.value || '';
    const kw = (document.getElementById('filterKeyword')?.value || '').trim().toLowerCase();

    return rooms.filter((r) => {
      if (activeCategoryId !== 'all' && String(r.categoryId) !== String(activeCategoryId)) return false;
      if (catSelect && String(r.categoryId) !== String(catSelect)) return false;
      if (khuVuc && !r.khuVuc.toLowerCase().includes(khuVuc) && !r.diaChi.toLowerCase().includes(khuVuc)) return false;
      if (kw) {
        const hay = `${r.tieuDe} ${r.diaChi} ${r.khuVuc} ${r.maPhong} ${r.categoryName}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      if (giaRange) {
        const [minStr, maxStr] = giaRange.split('-');
        const minP = Number(minStr || 0);
        const maxP = maxStr === 'max' ? Infinity : Number(maxStr || Infinity);
        if (r.gia < minP || r.gia > maxP) return false;
      }
      return true;
    });
  };

  const renderCategoryPills = () => {
    const wrap = document.getElementById('categoryPills');
    if (!wrap) return;
    const pills = [
      `<button type="button" class="cat-pill ${activeCategoryId === 'all' ? 'is-active' : ''}" data-cat="all">Tất cả (${rooms.length})</button>`,
      ...DATA.categories.map((c) => {
        const count = rooms.filter((r) => r.categoryId === c.id).length;
        return `<button type="button" class="cat-pill ${String(activeCategoryId) === String(c.id) ? 'is-active' : ''}" data-cat="${c.id}">${c.name} (${count})</button>`;
      }),
    ];
    wrap.innerHTML = pills.join('');
    wrap.querySelectorAll('[data-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCategoryId = btn.dataset.cat;
        const catSel = document.getElementById('filterCategory');
        if (catSel) catSel.value = activeCategoryId === 'all' ? '' : activeCategoryId;
        renderCategoryPills();
        renderRoomsGrid(getFilteredRooms());
      });
    });
  };

  const renderRoomsGrid = (list) => {
    const grid = document.getElementById('roomsGrid');
    const countEl = document.getElementById('roomsCountLabel');
    if (!grid) return;
    if (countEl) countEl.textContent = `Hiển thị ${list.length} phòng trọ phù hợp`;

    if (list.length === 0) {
      grid.innerHTML = `
        <div class="empty-state">
          <div class="empty-state__icon"><i class="fas fa-search"></i></div>
          <h3>Không tìm thấy phòng phù hợp</h3>
          <p>Thử thay đổi bộ lọc khu vực, mức giá hoặc từ khóa tìm kiếm nhé.</p>
        </div>
      `;
      return;
    }

    grid.innerHTML = list.map(buildRoomCardHtml).join('');
    grid.querySelectorAll('[data-open-room]').forEach((card) => {
      card.addEventListener('click', () => {
        activeRoomId = Number(card.dataset.openRoom);
        setView('details');
      });
    });
    grid.querySelectorAll('[data-fav-room]').forEach((btn) => {
      btn.addEventListener('click', (e) => toggleFav(btn.dataset.favRoom, e));
    });
  };

  const renderFavorites = () => {
    const grid = document.getElementById('favoritesGrid');
    if (!grid) return;
    const favRooms = rooms.filter((r) => favIds.includes(r.id));
    if (favRooms.length === 0) {
      grid.innerHTML = `
        <div class="empty-state">
          <div class="empty-state__icon"><i class="far fa-heart"></i></div>
          <h3>Chưa có phòng yêu thích nào</h3>
          <p>Nhấn biểu tượng trái tim trên thẻ phòng để lưu lại phòng bạn quan tâm.</p>
        </div>
      `;
      return;
    }
    grid.innerHTML = favRooms.map(buildRoomCardHtml).join('');
    grid.querySelectorAll('[data-open-room]').forEach((card) => {
      card.addEventListener('click', () => {
        activeRoomId = Number(card.dataset.openRoom);
        setView('details');
      });
    });
    grid.querySelectorAll('[data-fav-room]').forEach((btn) => {
      btn.addEventListener('click', (e) => toggleFav(btn.dataset.favRoom, e));
    });
  };

  const renderRoomDetails = (roomId) => {
    const container = document.getElementById('detailsContainer');
    const room = rooms.find((r) => r.id === Number(roomId)) || rooms[0];
    if (!container || !room) return;
    const isFav = favIds.includes(room.id);
    const isAvail = room.trangThai === 'ConTrong';

    container.innerHTML = `
      <div class="details-layout">
        <div class="details-main">
          <div class="details-card overflow-hidden">
            <div class="room-gallery">
              <div id="roomCarousel" class="carousel slide" data-bs-ride="carousel">
                <div class="carousel-inner">
                  ${room.images
                    .map(
                      (img, idx) => `
                    <div class="carousel-item ${idx === 0 ? 'active' : ''}">
                      <img src="${img}" class="d-block w-100" alt="${room.tieuDe}" />
                    </div>
                  `
                    )
                    .join('')}
                </div>
                ${
                  room.images.length > 1
                    ? `
                  <button class="carousel-control-prev" type="button" data-bs-target="#roomCarousel" data-bs-slide="prev">
                    <span class="carousel-control-prev-icon" aria-hidden="true"></span>
                  </button>
                  <button class="carousel-control-next" type="button" data-bs-target="#roomCarousel" data-bs-slide="next">
                    <span class="carousel-control-next-icon" aria-hidden="true"></span>
                  </button>
                `
                    : ''
                }
              </div>
              <span class="room-area-badge">${room.maPhong} · ${room.dienTich} m²</span>
            </div>

            <div class="details-info">
              <div class="details-title-row">
                <div>
                  <p class="details-label">Thông tin phòng trọ · ${room.categoryName}</p>
                  <h2 class="details-title">${room.tieuDe}</h2>
                </div>
                <button type="button" class="btn-favorite ${isFav ? 'active' : ''}" id="detailFavBtn" title="Lưu phòng yêu thích">
                  <i class="${isFav ? 'fas' : 'far'} fa-heart"></i>
                </button>
              </div>

              <p class="details-price">${Number(room.gia).toLocaleString('vi-VN')} <span>VNĐ / tháng</span></p>

              <div class="details-meta">
                <span><i class="fas fa-map-marker-alt"></i> ${room.diaChi}</span>
                <span><i class="fas fa-circle-info"></i> ${isAvail ? 'Đang còn trống' : 'Đã có khách thuê'}</span>
              </div>

              <div class="details-quick-facts">
                <div class="details-fact">
                  <span>Giá thuê</span>
                  <strong>${fmtVnd(room.gia)}</strong>
                </div>
                <div class="details-fact">
                  <span>Tiền cọc</span>
                  <strong>${fmtVnd(room.tienCoc)}</strong>
                </div>
                <div class="details-fact">
                  <span>Diện tích</span>
                  <strong>${room.dienTich} m²</strong>
                </div>
              </div>
            </div>
          </div>

          <div class="details-card details-section-pad">
            <h3 class="h5 fw-bold mb-2"><i class="fas fa-align-left text-primary me-2"></i>Mô tả chi tiết</h3>
            <p class="text-muted mb-3" style="line-height: 1.7">${room.moTa}</p>

            <h4 class="h6 fw-bold mb-2"><i class="fas fa-bolt text-primary me-2"></i>Bảng phí dịch vụ đi kèm</h4>
            <div class="details-services-grid">
              ${room.dichVu
                .map(
                  (dv) => `
                <div class="service-pill">
                  <span>${dv.ten}</span>
                  <strong>${dv.gia}</strong>
                </div>
              `
                )
                .join('')}
            </div>
          </div>

          <div class="details-card details-section-pad">
            <h3 class="h5 fw-bold mb-3"><i class="fas fa-star text-warning me-2"></i>Đánh giá từ người thuê (${room.reviews.length})</h3>
            ${
              room.reviews.length > 0
                ? room.reviews
                    .map(
                      (rv) => `
                <div class="border-bottom pb-2 mb-2">
                  <div class="d-flex justify-content-between">
                    <strong>${rv.ten}</strong>
                    <span class="text-warning">${'★'.repeat(rv.sao)}</span>
                  </div>
                  <p class="text-muted small mb-0">${rv.noiDung}</p>
                </div>
              `
                    )
                    .join('')
                : '<p class="text-muted small mb-0">Chưa có đánh giá nào cho phòng này.</p>'
            }
          </div>
        </div>

        <aside class="details-sidebar-card">
          <div class="d-flex align-items-center gap-3 pb-3 border-bottom mb-3">
            <img src="images/logo.png" alt="House88" style="width:48px;height:48px;border-radius:12px;object-fit:cover;background:#eff6ff;padding:4px;" />
            <div>
              <strong class="d-block">${DATA.thongTinNhaTro.tenChuTro}</strong>
              <small class="text-muted">Chủ nhà trọ ${DATA.thongTinNhaTro.tenNhaTro}</small>
            </div>
          </div>

          <p class="small text-muted mb-3">
            <i class="fas fa-phone text-primary me-2"></i>${DATA.thongTinNhaTro.soDienThoai}<br/>
            <i class="fas fa-envelope text-primary me-2"></i>${DATA.thongTinNhaTro.email}
          </p>

          <h4 class="h6 fw-bold mb-2">Đặt lịch xem phòng / Gửi yêu cầu thuê</h4>
          <form id="bookingForm" class="d-grid gap-2">
            <input type="text" class="form-control form-control-sm" id="bkName" placeholder="Họ và tên của bạn *" required />
            <input type="tel" class="form-control form-control-sm" id="bkPhone" placeholder="Số điện thoại liên hệ *" required />
            <input type="date" class="form-control form-control-sm" id="bkDate" required />
            <textarea class="form-control form-control-sm" id="bkNote" rows="2" placeholder="Ghi chú giờ hẹn hoặc nhu cầu ở..."></textarea>
            <button type="submit" class="btn btn-primary btn-sm py-2 mt-1" ${!isAvail ? 'disabled' : ''}>
              <i class="fas fa-calendar-check me-1"></i>
              ${isAvail ? 'Gửi yêu cầu đặt phòng' : 'Phòng đã có người thuê'}
            </button>
          </form>
        </aside>
      </div>
    `;

    document.getElementById('detailFavBtn')?.addEventListener('click', (e) => toggleFav(room.id, e));
    const dateInput = document.getElementById('bkDate');
    if (dateInput) dateInput.value = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

    document.getElementById('bookingForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const newBk = {
        id: Date.now(),
        roomId: room.id,
        maPhong: room.maPhong,
        tieuDe: room.tieuDe,
        hoTen: document.getElementById('bkName').value.trim(),
        soDienThoai: document.getElementById('bkPhone').value.trim(),
        ngayXem: document.getElementById('bkDate').value,
        ghiChu: document.getElementById('bkNote').value.trim(),
        trangThai: 'ChoDuyet',
      };
      bookings = [newBk, ...bookings];
      writeStore(KEYS.BOOKINGS, bookings);
      e.target.reset();
      showToast(`Đã gửi yêu cầu xem phòng ${room.maPhong}! Bạn có thể vào mục Quản Trị (Admin) để duyệt thử.`);
    });
  };

  const renderTenantPortal = () => {
    const content = document.getElementById('tenantContent');
    if (!content) return;

    document.querySelectorAll('[data-tenant-tab]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.tenantTab === tenantTab);
    });

    if (tenantTab === 'room') {
      content.innerHTML = `
        <div class="kpi-grid">
          <div class="kpi-card"><small>Phòng đang thuê</small><strong>P.204</strong></div>
          <div class="kpi-card"><small>Giá thuê / tháng</small><strong>${fmtVnd(1700000)}</strong></div>
          <div class="kpi-card"><small>Hóa đơn chưa đóng</small><strong>${invoices.filter((i) => i.trangThai !== 'DaThanhToan').length}</strong></div>
          <div class="kpi-card"><small>Yêu cầu sửa chữa</small><strong>${repairs.length}</strong></div>
        </div>
        <div class="panel-card">
          <h3 class="h5 fw-bold mb-3">Thông tin phòng đang thuê — P.204</h3>
          <div class="row g-3 align-items-center">
            <div class="col-md-4">
              <img src="images/rooms/da8234f2-deb2-47c4-9c50-a1e8294c1a93.jpg" alt="Phòng P.204" class="img-fluid rounded-3" />
            </div>
            <div class="col-md-8">
              <p class="mb-1"><strong>Tên phòng:</strong> Phòng Trọ Sạch Đẹp Giá Sinh Viên — Lê Hồng Phong</p>
              <p class="mb-1"><strong>Địa chỉ:</strong> 98 Lê Hồng Phong, Phường 7, TP. Vũng Tàu</p>
              <p class="mb-1"><strong>Khách thuê:</strong> Phạm Gia Huy · SĐT: 0396341395</p>
              <p class="mb-1"><strong>Hợp đồng:</strong> HĐ-2026-204 (01/06/2026 – 01/06/2027)</p>
              <span class="status-pill status-pill--ok mt-2">Đang hiệu lực</span>
            </div>
          </div>
        </div>
      `;
    } else if (tenantTab === 'invoices') {
      content.innerHTML = `
        <div class="panel-card">
          <h3 class="h5 fw-bold mb-3">Hóa đơn tiền phòng &amp; điện nước</h3>
          <div class="table-responsive">
            <table class="table align-middle">
              <thead>
                <tr>
                  <th>Mã HĐ</th>
                  <th>Tháng</th>
                  <th>Tiền phòng</th>
                  <th>Điện</th>
                  <th>Nước</th>
                  <th>Tổng cộng</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                ${invoices
                  .map((inv) => {
                    const dienTien = (inv.chiSoDienMoi - inv.chiSoDienCu) * inv.donGiaDien;
                    const nuocTien = (inv.chiSoNuocMoi - inv.chiSoNuocCu) * inv.donGiaNuoc;
                    const total = calcInvoiceTotal(inv);
                    const isPaid = inv.trangThai === 'DaThanhToan';
                    return `
                      <tr>
                        <td><strong>${inv.maHoaDon}</strong></td>
                        <td>${inv.thang}</td>
                        <td>${fmtVnd(inv.tienPhong)}</td>
                        <td>${inv.chiSoDienMoi - inv.chiSoDienCu} kWh (${fmtVnd(dienTien)})</td>
                        <td>${inv.chiSoNuocMoi - inv.chiSoNuocCu} m³ (${fmtVnd(nuocTien)})</td>
                        <td class="fw-bold text-primary">${fmtVnd(total)}</td>
                        <td><span class="status-pill ${isPaid ? 'status-pill--ok' : 'status-pill--warn'}">${isPaid ? 'Đã thanh toán' : 'Chưa thanh toán'}</span></td>
                        <td>
                          ${
                            isPaid
                              ? '<span class="text-muted small">Hoàn tất</span>'
                              : `<button type="button" class="btn btn-sm btn-primary" data-pay-inv="${inv.id}">Thanh toán QR</button>`
                          }
                        </td>
                      </tr>
                    `;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
      content.querySelectorAll('[data-pay-inv]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const inv = invoices.find((x) => x.id === Number(btn.dataset.payInv));
          if (!inv) return;
          document.getElementById('qrModalTitle').textContent = `Thanh toán ${inv.maHoaDon} (${inv.thang})`;
          document.getElementById('qrModalAmount').textContent = fmtVnd(calcInvoiceTotal(inv));
          const confirmBtn = document.getElementById('confirmQrPayBtn');
          confirmBtn.dataset.invId = inv.id;
          const modal = new window.bootstrap.Modal(document.getElementById('qrPayModal'));
          modal.show();
        });
      });
    } else if (tenantTab === 'repairs') {
      content.innerHTML = `
        <div class="panel-card">
          <h3 class="h5 fw-bold mb-3">Gửi yêu cầu sửa chữa</h3>
          <form id="repairForm" class="row g-2 mb-4">
            <div class="col-md-6">
              <input type="text" class="form-control" id="repairTitle" placeholder="Mô tả sự cố (VD: Hỏng bóng đèn, nghẹt bồn rửa...)" required />
            </div>
            <div class="col-md-3">
              <select class="form-select" id="repairLevel">
                <option value="Bình thường">Bình thường</option>
                <option value="Khẩn cấp">Khẩn cấp</option>
              </select>
            </div>
            <div class="col-md-3">
              <button type="submit" class="btn btn-primary w-100">Gửi yêu cầu</button>
            </div>
          </form>
          <div class="table-responsive">
            <table class="table align-middle">
              <thead><tr><th>Phòng</th><th>Nội dung</th><th>Mức độ</th><th>Ngày gửi</th><th>Trạng thái</th></tr></thead>
              <tbody>
                ${repairs
                  .map(
                    (rp) => `
                  <tr>
                    <td><strong>${rp.maPhong}</strong></td>
                    <td>${rp.tieuDe}</td>
                    <td>${rp.mucDo}</td>
                    <td>${rp.ngayGui}</td>
                    <td><span class="status-pill ${rp.trangThai === 'DaXong' ? 'status-pill--ok' : 'status-pill--warn'}">${rp.trangThai === 'DaXong' ? 'Đã sửa xong' : 'Đang xử lý'}</span></td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
      document.getElementById('repairForm')?.addEventListener('submit', (e) => {
        e.preventDefault();
        repairs = [
          {
            id: Date.now(),
            maPhong: 'P.204',
            khachThue: 'Phạm Gia Huy',
            tieuDe: document.getElementById('repairTitle').value.trim(),
            mucDo: document.getElementById('repairLevel').value,
            ngayGui: new Date().toISOString().slice(0, 10),
            trangThai: 'DangXuLy',
          },
          ...repairs,
        ];
        writeStore(KEYS.REPAIRS, repairs);
        showToast('Đã gửi yêu cầu sửa chữa tới chủ trọ!');
        renderTenantPortal();
      });
    }
  };

  const renderAdminPortal = () => {
    const content = document.getElementById('adminContent');
    if (!content) return;

    document.querySelectorAll('[data-admin-tab]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.adminTab === adminTab);
    });

    const availCount = rooms.filter((r) => r.trangThai === 'ConTrong').length;
    const paidTotal = invoices
      .filter((i) => i.trangThai === 'DaThanhToan')
      .reduce((s, i) => s + calcInvoiceTotal(i), 0);
    const pendingBookings = bookings.filter((b) => b.trangThai === 'ChoDuyet').length;

    if (adminTab === 'overview') {
      content.innerHTML = `
        <div class="kpi-grid">
          <div class="kpi-card"><small>Tổng số phòng</small><strong>${rooms.length}</strong></div>
          <div class="kpi-card"><small>Phòng đang trống</small><strong class="text-success">${availCount}</strong></div>
          <div class="kpi-card"><small>Yêu cầu thuê chờ duyệt</small><strong class="text-warning">${pendingBookings}</strong></div>
          <div class="kpi-card"><small>Doanh thu đã thu</small><strong class="text-primary">${fmtVnd(paidTotal)}</strong></div>
        </div>
        <div class="panel-card">
          <h3 class="h5 fw-bold mb-3">Tình trạng phòng trọ (Sơ đồ nhanh)</h3>
          <div class="row g-3">
            ${rooms
              .map(
                (r) => `
              <div class="col-md-4">
                <div class="border rounded-3 p-3 bg-light">
                  <div class="d-flex justify-content-between align-items-center mb-1">
                    <strong>${r.maPhong}</strong>
                    <span class="status-pill ${r.trangThai === 'ConTrong' ? 'status-pill--ok' : 'status-pill--danger'}">
                      ${r.trangThai === 'ConTrong' ? 'Còn trống' : 'Đã thuê'}
                    </span>
                  </div>
                  <div class="small text-muted text-truncate mb-2">${r.tieuDe}</div>
                  <div class="fw-bold text-primary">${fmtVnd(r.gia)}/tháng</div>
                </div>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      `;
    } else if (adminTab === 'rooms') {
      content.innerHTML = `
        <div class="panel-card">
          <h3 class="h5 fw-bold mb-3">Quản lý danh sách phòng trọ</h3>
          <div class="table-responsive">
            <table class="table align-middle">
              <thead><tr><th>Mã</th><th>Tên phòng</th><th>Khu vực</th><th>Giá thuê</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
              <tbody>
                ${rooms
                  .map(
                    (r) => `
                  <tr>
                    <td><strong>${r.maPhong}</strong></td>
                    <td>${r.tieuDe}</td>
                    <td>${r.khuVuc}</td>
                    <td class="fw-bold text-primary">${fmtVnd(r.gia)}</td>
                    <td><span class="status-pill ${r.trangThai === 'ConTrong' ? 'status-pill--ok' : 'status-pill--danger'}">${r.trangThai === 'ConTrong' ? 'Còn trống' : 'Đã thuê'}</span></td>
                    <td>
                      <button type="button" class="btn btn-sm btn-outline-primary" data-toggle-room="${r.id}">
                        Đổi sang ${r.trangThai === 'ConTrong' ? 'Đã thuê' : 'Còn trống'}
                      </button>
                    </td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
      content.querySelectorAll('[data-toggle-room]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = Number(btn.dataset.toggleRoom);
          rooms = rooms.map((r) =>
            r.id === id ? { ...r, trangThai: r.trangThai === 'ConTrong' ? 'DaThue' : 'ConTrong' } : r
          );
          writeStore(KEYS.ROOMS, rooms);
          renderRoomsGrid(getFilteredRooms());
          renderAdminPortal();
          showToast('Đã cập nhật trạng thái phòng!');
        });
      });
    } else if (adminTab === 'bookings') {
      content.innerHTML = `
        <div class="panel-card">
          <h3 class="h5 fw-bold mb-3">Duyệt yêu cầu xem &amp; thuê phòng</h3>
          <div class="table-responsive">
            <table class="table align-middle">
              <thead><tr><th>Phòng</th><th>Khách hàng</th><th>SĐT</th><th>Ngày hẹn</th><th>Ghi chú</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
              <tbody>
                ${bookings
                  .map(
                    (b) => `
                  <tr>
                    <td><strong>${b.maPhong}</strong></td>
                    <td>${b.hoTen}</td>
                    <td>${b.soDienThoai}</td>
                    <td>${b.ngayXem}</td>
                    <td class="small text-muted">${b.ghiChu || '—'}</td>
                    <td>
                      <span class="status-pill ${
                        b.trangThai === 'DaXacNhan'
                          ? 'status-pill--ok'
                          : b.trangThai === 'TuChoi'
                          ? 'status-pill--danger'
                          : 'status-pill--warn'
                      }">${b.trangThai === 'DaXacNhan' ? 'Đã xác nhận' : b.trangThai === 'TuChoi' ? 'Đã từ chối' : 'Chờ duyệt'}</span>
                    </td>
                    <td>
                      ${
                        b.trangThai === 'ChoDuyet'
                          ? `<button type="button" class="btn btn-sm btn-success me-1" data-approve-bk="${b.id}">Duyệt</button>
                             <button type="button" class="btn btn-sm btn-outline-danger" data-reject-bk="${b.id}">Từ chối</button>`
                          : '<span class="text-muted small">Đã xử lý</span>'
                      }
                    </td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
      content.querySelectorAll('[data-approve-bk]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = Number(btn.dataset.approveBk);
          bookings = bookings.map((b) => (b.id === id ? { ...b, trangThai: 'DaXacNhan' } : b));
          writeStore(KEYS.BOOKINGS, bookings);
          renderAdminPortal();
          showToast('Đã duyệt yêu cầu hẹn xem phòng!');
        });
      });
      content.querySelectorAll('[data-reject-bk]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = Number(btn.dataset.rejectBk);
          bookings = bookings.map((b) => (b.id === id ? { ...b, trangThai: 'TuChoi' } : b));
          writeStore(KEYS.BOOKINGS, bookings);
          renderAdminPortal();
          showToast('Đã từ chối yêu cầu.');
        });
      });
    } else if (adminTab === 'invoices') {
      content.innerHTML = `
        <div class="panel-card">
          <h3 class="h5 fw-bold mb-3">Thu tiền &amp; Hóa đơn điện nước</h3>
          <div class="table-responsive">
            <table class="table align-middle">
              <thead><tr><th>Mã HĐ</th><th>Phòng</th><th>Khách thuê</th><th>Tháng</th><th>Tổng tiền</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
              <tbody>
                ${invoices
                  .map((inv) => {
                    const isPaid = inv.trangThai === 'DaThanhToan';
                    return `
                      <tr>
                        <td><strong>${inv.maHoaDon}</strong></td>
                        <td>${inv.maPhong}</td>
                        <td>${inv.khachThue}</td>
                        <td>${inv.thang}</td>
                        <td class="fw-bold text-primary">${fmtVnd(calcInvoiceTotal(inv))}</td>
                        <td><span class="status-pill ${isPaid ? 'status-pill--ok' : 'status-pill--warn'}">${isPaid ? 'Đã thu' : 'Chưa thu'}</span></td>
                        <td>
                          ${
                            isPaid
                              ? '<span class="text-muted small">Hoàn tất</span>'
                              : `<button type="button" class="btn btn-sm btn-primary" data-mark-paid="${inv.id}">Xác nhận đã thu</button>`
                          }
                        </td>
                      </tr>
                    `;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
      content.querySelectorAll('[data-mark-paid]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = Number(btn.dataset.markPaid);
          invoices = invoices.map((i) => (i.id === id ? { ...i, trangThai: 'DaThanhToan' } : i));
          writeStore(KEYS.INVOICES, invoices);
          renderAdminPortal();
          showToast('Đã xác nhận thu tiền hóa đơn!');
        });
      });
    } else if (adminTab === 'repairs') {
      content.innerHTML = `
        <div class="panel-card">
          <h3 class="h5 fw-bold mb-3">Yêu cầu sửa chữa từ khách thuê</h3>
          <div class="table-responsive">
            <table class="table align-middle">
              <thead><tr><th>Phòng</th><th>Khách thuê</th><th>Nội dung</th><th>Ngày gửi</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
              <tbody>
                ${repairs
                  .map(
                    (rp) => `
                  <tr>
                    <td><strong>${rp.maPhong}</strong></td>
                    <td>${rp.khachThue}</td>
                    <td>${rp.tieuDe}</td>
                    <td>${rp.ngayGui}</td>
                    <td><span class="status-pill ${rp.trangThai === 'DaXong' ? 'status-pill--ok' : 'status-pill--warn'}">${rp.trangThai === 'DaXong' ? 'Đã xong' : 'Đang xử lý'}</span></td>
                    <td>
                      ${
                        rp.trangThai === 'DaXong'
                          ? '<span class="text-muted small">Hoàn tất</span>'
                          : `<button type="button" class="btn btn-sm btn-success" data-done-rp="${rp.id}">Đánh dấu đã xong</button>`
                      }
                    </td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
      content.querySelectorAll('[data-done-rp]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = Number(btn.dataset.doneRp);
          repairs = repairs.map((r) => (r.id === id ? { ...r, trangThai: 'DaXong' } : r));
          writeStore(KEYS.REPAIRS, repairs);
          renderAdminPortal();
          showToast('Đã hoàn tất xử lý yêu cầu sửa chữa!');
        });
      });
    }
  };

  // Khởi tạo sự kiện điều hướng & lọc
  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => setView(btn.dataset.nav));
  });

  document.querySelectorAll('[data-tenant-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      tenantTab = btn.dataset.tenantTab;
      renderTenantPortal();
    });
  });

  document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      adminTab = btn.dataset.adminTab;
      renderAdminPortal();
    });
  });

  document.getElementById('searchForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const list = getFilteredRooms();
    renderRoomsGrid(list);
    document.getElementById('roomsSection')?.scrollIntoView({ behavior: 'smooth' });
  });

  document.getElementById('resetFilterBtn')?.addEventListener('click', () => {
    document.getElementById('searchForm')?.reset();
    activeCategoryId = 'all';
    renderCategoryPills();
    renderRoomsGrid(rooms);
  });

  document.getElementById('confirmQrPayBtn')?.addEventListener('click', (e) => {
    const invId = Number(e.currentTarget.dataset.invId);
    invoices = invoices.map((i) => (i.id === invId ? { ...i, trangThai: 'DaThanhToan' } : i));
    writeStore(KEYS.INVOICES, invoices);
    window.bootstrap.Modal.getInstance(document.getElementById('qrPayModal'))?.hide();
    renderTenantPortal();
    showToast('Thanh toán hóa đơn thành công!');
  });

  // Render lần đầu
  updateFavBadge();
  renderCategoryPills();
  renderRoomsGrid(rooms);
})();
