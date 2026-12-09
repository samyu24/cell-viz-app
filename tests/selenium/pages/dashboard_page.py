from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from .base_page import BasePage


class DashboardPage(BasePage):
    LAYOUT = (By.ID, "app-main-layout")
    SIDEBAR = (By.ID, "sidebar-navigation")
    DASH_ROOT = (By.ID, "research-dashboard-root")
    NAV_DASH = (By.ID, "nav-tab-dashboard")
    NAV_EXPS = (By.ID, "nav-tab-experiments")
    NAV_REPORTS = (By.ID, "nav-tab-reports")
    NAV_SETTINGS = (By.ID, "nav-tab-settings")
    LOGOUT_BTN = (By.ID, "logout-btn")
    NEW_EXP_BTN = (By.XPATH, "//button[contains(., 'NEW EXPERIMENT')]")

    def open_tab(self, btn_id: str, root_id: str):
        self.safe_click(self.wait_clickable(By.ID, btn_id))
        return self.wait_visible(By.ID, root_id, timeout=15)

    def open_dashboard(self):
        return self.open_tab("nav-tab-dashboard", "research-dashboard-root")

    def open_new_experiment_modal(self):
        self.open_dashboard()
        self.safe_click(self.wait_clickable(*self.NEW_EXP_BTN))
        return self.wait_visible(By.XPATH, "//h3[contains(., 'Create New Experiment')]")

    def kpi_total_experiments(self) -> int:
        dash = self.open_dashboard()
        WebDriverWait(self.driver, 10).until(
            lambda d: int(
                d.find_element(*self.DASH_ROOT)
                .find_elements(By.CSS_SELECTOR, ".text-3xl.font-bold")[0]
                .text.strip()
            ) >= 1
        )
        nums = dash.find_elements(By.CSS_SELECTOR, ".text-3xl.font-bold")
        return int(nums[0].text.strip())

    def logout(self) -> None:
        self.safe_click(self.wait_clickable(*self.LOGOUT_BTN))
        self.wait_visible(By.ID, "login-page-root", timeout=15)
