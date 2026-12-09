from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from .base_page import BasePage


class ExperimentsLogPage(BasePage):
    ROOT = (By.ID, "experiments-log-root")

    def open(self):
        self.safe_click(self.wait_clickable(By.ID, "nav-tab-experiments"))
        return self.wait_visible(*self.ROOT, timeout=15)

    def search(self, query: str):
        root = self.wait_visible(*self.ROOT)
        inp = root.find_element(By.TAG_NAME, "input")
        self.clear_and_type(inp, query)
        return root

    def filter_status(self, status_val: str):
        root = self.wait_visible(*self.ROOT)
        btn = root.find_element(By.XPATH, f".//button[normalize-space()='{status_val}']")
        self.safe_click(btn)
        return root

    def open_experiment(self, title_substr: str):
        self.search(title_substr)
        self.filter_status("all")
        row = self.wait_clickable(
            By.XPATH, f"//*[@id='experiments-log-root']//td[contains(., '{title_substr}')]"
        )
        self.safe_click(row)
        return self.wait_visible(By.ID, "experiment-workspace-root", timeout=15)
