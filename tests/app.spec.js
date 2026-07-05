const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => window.localStorage.clear());
});

test('학생 추가 시 명단에 표시된다', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.__addStudent('김민준'));
  await page.evaluate(() => window.__setTab('students'));

  const state = await page.evaluate(() => window.__getState());
  expect(state.students.length).toBe(1);
  expect(state.students[0].name).toBe('김민준');

  await expect(page.getByTestId('student-table')).toBeVisible();
  await expect(page.getByTestId('student-table')).toContainText('김민준');
});

test('수입 거래를 추가하면 총수입에 반영된다', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.__addTransaction({
    type: 'income', category: '우유값', amount: 5000, date: '2026-03-05', memo: '3월 우유값'
  }));

  const totalIncome = page.getByTestId('total-income');
  await expect(totalIncome).toHaveText('₩5,000');
});

test('지출 거래를 추가하면 총지출에 반영된다', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.__addTransaction({
    type: 'expense', category: '현장학습비', amount: 12000, date: '2026-03-10', memo: '현장학습'
  }));

  const totalExpense = page.getByTestId('total-expense');
  await expect(totalExpense).toHaveText('₩12,000');
});

test('정산 계산 시 1인당 금액 합계가 잔액과 정확히 일치한다 (나머지 배분 포함)', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    window.__addStudent('학생1');
    window.__addStudent('학생2');
    window.__addStudent('학생3');
    window.__addTransaction({ type: 'income', category: '학급운영비', amount: 1000, date: '2026-03-01', memo: '' });
  });

  const settlement = await page.evaluate(() => window.__settle());

  expect(settlement.balance).toBe(1000);
  expect(settlement.studentAmounts.length).toBe(3);

  const sum = settlement.studentAmounts.reduce((acc, s) => acc + s.amount, 0);
  expect(sum).toBe(1000);

  const amounts = settlement.studentAmounts.map((s) => s.amount).sort((a, b) => b - a);
  expect(amounts).toEqual([334, 333, 333]);

  await page.evaluate(() => window.__setTab('settlement'));
  await expect(page.getByTestId('settlement-table')).toBeVisible();
  await expect(page.getByTestId('settlement-overall-badge')).toContainText('환급');
});

test('데이터가 localStorage에 저장되어 새 페이지에서도 유지된다', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(() => {
    window.__addStudent('영속성테스트학생');
    window.__addTransaction({ type: 'income', category: '기타', amount: 3000, date: '2026-03-01', memo: '' });
  });

  const newPage = await context.newPage();
  await newPage.goto('/');
  const state = await newPage.evaluate(() => window.__getState());

  expect(state.students.some((s) => s.name === '영속성테스트학생')).toBe(true);
  expect(state.transactions.some((t) => t.amount === 3000)).toBe(true);
  await expect(newPage.getByTestId('total-income')).toHaveText('₩3,000');
});

test('JSON 내보내기 버튼이 존재하며 클릭 가능하다', async ({ page }) => {
  await page.goto('/');
  const exportBtn = page.getByTestId('btn-export');
  await expect(exportBtn).toBeVisible();
  await expect(exportBtn).toBeEnabled();

  const downloadPromise = page.waitForEvent('download');
  await exportBtn.click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toContain('semester-finance');
});

test('거래 삭제 시 목록과 집계에서 제거된다', async ({ page }) => {
  await page.goto('/');
  page.on('dialog', (dialog) => dialog.accept());

  const tx = await page.evaluate(() => window.__addTransaction({
    type: 'income', category: '간식비', amount: 2000, date: '2026-03-15', memo: '테스트'
  }));
  await page.evaluate(() => window.__setTab('transactions'));

  await expect(page.getByTestId(`tx-row-${tx.id}`)).toBeVisible();
  await page.getByTestId(`delete-tx-${tx.id}`).click();

  await expect(page.getByTestId(`tx-row-${tx.id}`)).toHaveCount(0);
  await expect(page.getByTestId('total-income')).toHaveText('₩0');
});
