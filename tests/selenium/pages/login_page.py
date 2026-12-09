from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from .base_page import BasePage


class LoginPage(BasePage):
    ROOT = (By.ID, "login-page-root")
    EMAIL = (By.ID, "auth-email-input")
    PASSWORD = (By.ID, "auth-password-input")
    SIGNUP_NAME = (By.ID, "signup-name-input")
    SUBMIT = (By.ID, "auth-submit-btn")
    TOGGLE_MODE = (By.ID, "toggle-auth-mode-btn")
    ERR_BANNER = (By.CSS_SELECTOR, "#login-page-root .bg-red-50")

    def open(self) -> None:
        self.driver.get(self.base_url)
        self.wait_visible(*self.ROOT, timeout=25)

    def root_text(self) -> str:
        return self.wait_visible(*self.ROOT).text

    def login(self, email: str, password: str, clear_storage: bool = False) -> None:
        if clear_storage:
            self.driver.get(self.base_url)
            self.driver.execute_script("localStorage.clear();")
            self.driver.get(self.base_url)
        self.clear_and_type(self.wait_visible(*self.EMAIL), email)
        self.clear_and_type(self.wait_visible(*self.PASSWORD), password)
        self.safe_click(self.wait_clickable(*self.SUBMIT))
        self.wait_visible(By.ID, "app-main-layout", timeout=20)

    def attempt_invalid_login(self, email: str, password: str) -> None:
        self.clear_and_type(self.wait_visible(*self.EMAIL), email)
        self.clear_and_type(self.wait_visible(*self.PASSWORD), password)
        self.safe_click(self.wait_clickable(*self.SUBMIT))
        WebDriverWait(self.driver, 10).until(
            lambda d: len(d.find_elements(*self.ERR_BANNER)) > 0
            or d.find_element(*self.EMAIL).get_attribute("validationMessage") != ""
        )

    def toggle_mode(self) -> None:
        self.safe_click(self.wait_clickable(*self.TOGGLE_MODE))

    def signup(self, full_name: str, email: str, password: str, expect_success: bool = True):
        self.clear_and_type(self.wait_visible(*self.SIGNUP_NAME), full_name)
        self.clear_and_type(self.wait_visible(*self.EMAIL), email)
        self.clear_and_type(self.wait_visible(*self.PASSWORD), password)
        self.safe_click(self.wait_clickable(*self.SUBMIT))
        if expect_success:
            self.wait_visible(By.ID, "app-main-layout", timeout=20)
            return None
        return self.wait_visible(*self.ERR_BANNER, timeout=10)
