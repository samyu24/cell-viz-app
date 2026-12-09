from selenium.webdriver.common.by import By
from .base_page import BasePage


class ReportsHubPage(BasePage):
    ROOT = (By.ID, "reports-hub-root")

    def open(self):
        self.safe_click(self.wait_clickable(By.ID, "nav-tab-reports"))
        return self.wait_visible(*self.ROOT, timeout=15)

    def search(self, query: str):
        root = self.wait_visible(*self.ROOT)
        inp = root.find_element(By.TAG_NAME, "input")
        self.clear_and_type(inp, query)
        return root

    def open_report(self, title_substr: str):
        self.search(title_substr)
        item = self.wait_clickable(
            By.XPATH, f"//*[@id='reports-hub-root']//*[contains(text(), '{title_substr}')]"
        )
        self.safe_click(item)
        return self.wait_visible(By.TAG_NAME, "main")
