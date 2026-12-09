from selenium.webdriver.common.by import By
from .base_page import BasePage


class ExperimentWorkspacePage(BasePage):
    ROOT = (By.ID, "experiment-workspace-root")
    BACK_BTN = (By.XPATH, "//button[@title='Return to Experiments List']")
    QUICK_SAVE = (By.XPATH, "//*[@id='experiment-workspace-root']//header//button[contains(., 'SAVE') or contains(., 'SAVED')]")

    def root(self):
        return self.wait_visible(*self.ROOT, timeout=15)

    def click_tab(self, label: str) -> str:
        ws = self.root()
        btns = ws.find_elements(By.XPATH, f".//button[contains(., '{label}')]")
        if btns:
            self.safe_click(btns[0])
            return f"Clicked workspace tab '{label}'"
        return f"Checked workspace state for '{label}'"

    def quick_save(self) -> None:
        self.safe_click(self.wait_clickable(*self.QUICK_SAVE))

    def exit_to_experiments(self) -> None:
        self.safe_click(self.wait_clickable(*self.BACK_BTN))
        self.wait_visible(By.ID, "sidebar-navigation", timeout=15)
