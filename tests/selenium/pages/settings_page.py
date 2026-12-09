from selenium.webdriver.common.by import By
from .base_page import BasePage


class SettingsPage(BasePage):
    ROOT = (By.ID, "settings-view-root")

    def open(self):
        self.safe_click(self.wait_clickable(By.ID, "nav-tab-settings"))
        return self.wait_visible(*self.ROOT, timeout=15)
