// modal.js — 動態注入登入／註冊視窗（所有頁面共用）
(function () {
  const box = 'width:100%;border:1px solid #ddd;border-radius:8px;padding:9px 12px;font-size:14px;font-family:inherit;outline:none;background:#fff';
  const err = 'display:none;color:#C23B17;font-size:12px;margin-bottom:.75rem;background:#FAECE7;padding:8px 12px;border-radius:6px';
  const html = `
<div class="modal-overlay" id="modalOverlay" onclick="if(event.target===this)closeModal()">
  <div class="modal" style="max-height:90vh;overflow-y:auto">
    <button class="modal-close" onclick="closeModal()">✕</button>

    <div id="loginView">
      <h2>登入 RatePro</h2><p>使用國北教大校內信登入</p>
      <div id="loginError" style="${err}"></div>
      <div class="form-group"><label>學校信箱</label>
        <input type="email" id="loginEmail" placeholder="帳號@grad.ntue.edu.tw" style="${box}">
        <div class="form-hint">僅接受 @grad.ntue.edu.tw 結尾的信箱</div>
      </div>
      <div class="form-group"><label>密碼</label>
        <input type="password" id="loginPassword" placeholder="輸入密碼" style="${box}" onkeydown="if(event.key==='Enter')doLogin()">
      </div>
      <button class="modal-btn" id="loginBtn" onclick="doLogin()">登入</button>
      <div class="modal-divider">或</div>
      <div class="modal-switch">還沒有帳號？<a onclick="switchModalView('register')" style="cursor:pointer">立即註冊</a></div>
    </div>

    <div id="registerView" style="display:none">
      <h2>註冊帳號</h2><p>加入國北教大課程評價社群</p>
      <div id="regError" style="${err}"></div>
      <div class="form-group"><label>學校信箱 <span style="color:#E24B4A">*</span></label>
        <input type="email" id="regEmail" placeholder="帳號@grad.ntue.edu.tw" style="${box}">
        <div class="form-hint">系統會寄送驗證信到此信箱，點連結後才能登入</div>
      </div>
      <div class="form-group"><label>設定密碼 <span style="color:#E24B4A">*</span></label>
        <input type="password" id="regPassword" placeholder="至少 8 個字元" style="${box}">
      </div>
      <div class="form-group"><label>顯示名稱</label>
        <input type="text" id="regName" placeholder="例如：教傳所碩一（選填）" style="${box}">
      </div>
      <div class="form-group"><label>身份 <span style="color:#E24B4A">*</span></label>
        <select id="regRole" onchange="onRoleChange()" style="${box}">
          <option value="">請選擇身份</option>
          <option value="student">在學生</option>
          <option value="alumni">校友</option>
          <option value="teacher">教師</option>
        </select>
      </div>
      <div id="regDeptRow" style="display:none" class="form-group"><label>就讀系所 <span style="color:#E24B4A">*</span></label>
        <select id="regDept" style="${box}">
          <option value="">請選擇系所</option>
          <option value="edu">教育學系</option>
          <option value="cs">數位科技設計學系</option>
          <option value="lang">語文與創作學系</option>
          <option value="art">藝術與造型設計學系</option>
          <option value="math">數學暨資訊教育學系</option>
          <option value="sci">自然科學教育學系</option>
          <option value="social">社會與區域發展學系</option>
          <option value="pe">體育學系</option>
          <option value="music">音樂學系</option>
          <option value="ceac">課程與教學傳播科技研究所</option>
        </select>
      </div>
      <div id="regGradeRow" style="display:none" class="form-group"><label>就讀級數</label>
        <select id="regGrade" style="${box}">
          <option value="">請選擇（選填）</option>
          <option value="大一">大一</option><option value="大二">大二</option>
          <option value="大三">大三</option><option value="大四">大四</option>
          <option value="碩一">碩一</option><option value="碩二">碩二</option>
          <option value="博士生">博士生</option>
          <option value="畢業 1–3 年">畢業 1–3 年</option>
          <option value="畢業 4–8 年">畢業 4–8 年</option>
          <option value="畢業 8 年以上">畢業 8 年以上</option>
        </select>
      </div>
      <button class="modal-btn" id="registerBtn" onclick="doRegister()">註冊並寄送驗證信</button>
      <div class="modal-switch" style="margin-top:.75rem">已有帳號？<a onclick="switchModalView('login')" style="cursor:pointer">返回登入</a></div>
    </div>

    <div id="successView" style="display:none;text-align:center;padding:1rem 0">
      <div style="width:60px;height:60px;border-radius:50%;background:#E1F5EE;display:flex;align-items:center;justify-content:center;margin:0 auto 1rem;font-size:26px;color:#1D9E75">✓</div>
      <h2 id="successTitle"></h2>
      <p id="successMsg" style="margin-bottom:1.5rem;color:#666;font-size:14px;line-height:1.7"></p>
      <button class="modal-btn" onclick="closeModal()">我知道了</button>
    </div>
  </div>
</div>`;
  document.body.insertAdjacentHTML('afterbegin', html);
})();
