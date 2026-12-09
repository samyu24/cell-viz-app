import os
from selenium.common.exceptions import ElementClickInterceptedException
from selenium.webdriver.common.actions import interaction
from selenium.webdriver.common.actions.action_builder import ActionBuilder
from selenium.webdriver.common.actions.pointer_input import PointerInput
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait


class MobileBasePage:
    def __init__(self, driver, base_url: str, screenshots_dir: str):
        self.driver = driver
        self.base_url = base_url.rstrip("/")
        self.screenshots_dir = screenshots_dir
        os.makedirs(self.screenshots_dir, exist_ok=True)

    def wait_visible(self, by, selector, timeout: int = 15):
        return WebDriverWait(self.driver, timeout).until(
            EC.visibility_of_element_located((by, selector))
        )

    def wait_clickable(self, by, selector, timeout: int = 15):
        return WebDriverWait(self.driver, timeout).until(
            EC.element_to_be_clickable((by, selector))
        )

    def safe_click(self, el) -> None:
        self.driver.execute_script(
            "arguments[0].scrollIntoView({block:'center', inline:'center'});", el
        )
        try:
            el.click()
        except ElementClickInterceptedException:
            self.driver.execute_script("arguments[0].click();", el)

    def clear_and_type(self, el, text: str) -> None:
        self.driver.execute_script(
            "arguments[0].scrollIntoView({block:'center', inline:'center'});", el
        )
        try:
            el.click()
        except ElementClickInterceptedException:
            self.driver.execute_script("arguments[0].focus();", el)
        el.send_keys(Keys.CONTROL, "a")
        el.send_keys(Keys.BACKSPACE)
        if text:
            el.send_keys(text)

    def w3c_swipe_vertical(self, start_y: int = 600, end_y: int = 200, x: int = 195) -> None:
        pointer = PointerInput(interaction.POINTER_TOUCH, "finger")
        actions = ActionBuilder(self.driver, mouse=pointer)
        actions.pointer_action.move_to_location(x, start_y)
        actions.pointer_action.pointer_down()
        actions.pointer_action.pause(0.05)
        actions.pointer_action.move_to_location(x, end_y)
        actions.pointer_action.pointer_up()
        actions.perform()

    def w3c_tap_element(self, el) -> None:
        self.driver.execute_script(
            "arguments[0].scrollIntoView({block:'center', inline:'center'});", el
        )
        cx, cy = self.driver.execute_script(
            "const r = arguments[0].getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)];",
            el,
        )
        pointer = PointerInput(interaction.POINTER_TOUCH, "finger")
        actions = ActionBuilder(self.driver, mouse=pointer)
        actions.pointer_action.move_to_location(max(1, int(cx)), max(1, int(cy)))
        actions.pointer_action.pointer_down()
        actions.pointer_action.pause(0.05)
        actions.pointer_action.pointer_up()
        actions.perform()

    def capture_screenshot(self, case_id: str) -> str:
        path = os.path.join(self.screenshots_dir, f"{case_id}.png")
        try:
            self.driver.save_screenshot(path)
            return path
        except Exception:
            return ""


class MobileLoginPage(MobileBasePage):
    def open(self) -> None:
        self.driver.get(self.base_url)
        self.wait_visible(By.CSS_SELECTOR, "#login-page-root", timeout=20)

    def login_mobile(self, email: str, password: str) -> None:
        self.driver.get(self.base_url)
        self.driver.execute_script("localStorage.clear();")
        self.driver.get(self.base_url)
        self.clear_and_type(self.wait_visible(By.CSS_SELECTOR, "#auth-email-input"), email)
        self.clear_and_type(self.wait_visible(By.CSS_SELECTOR, "#auth-password-input"), password)
        self.safe_click(self.wait_clickable(By.CSS_SELECTOR, "#auth-submit-btn"))
        self.wait_visible(By.CSS_SELECTOR, "#app-main-layout", timeout=20)


class MobileDashboardPage(MobileBasePage):
    def open_tab(self, tab_id: str, root_id: str):
        self.safe_click(self.wait_clickable(By.CSS_SELECTOR, f"#{tab_id}"))
        return self.wait_visible(By.CSS_SELECTOR, f"#{root_id}", timeout=15)
