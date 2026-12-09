from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import Select, WebDriverWait
from .base_page import BasePage


class NewExperimentModalPage(BasePage):
    HEADING = (By.XPATH, "//h3[contains(., 'Create New Experiment')]")
    CANCEL_BTN = (By.XPATH, "//button[normalize-space()='Cancel']")
    MICROSCOPY_BTN = (By.XPATH, "//button[contains(., 'MICROSCOPY ANALYSIS')]")
    MTT_BTN = (By.XPATH, "//button[contains(., 'MTT ASSAY')]")
    TITLE_INPUT = (By.XPATH, "//input[@placeholder='e.g. U87 Glioblastoma Cytotoxicity Assay']")
    COMPOUND_INPUT = (By.XPATH, "//input[@placeholder='e.g. Doxorubicin']")
    CREATE_BTN = (By.XPATH, "//button[contains(., 'CREATE EXPERIMENT')]")

    def close(self) -> None:
        self.safe_click(self.wait_clickable(*self.CANCEL_BTN))
        WebDriverWait(self.driver, 5).until(
            lambda d: len(d.find_elements(*self.HEADING)) == 0
        )

    def select_cell_line(self, line: str, custom_name: str = "SH-SY5Y") -> None:
        btn = self.driver.find_element(By.XPATH, "//label[contains(., 'Cell Line')]/following-sibling::div/button")
        self.safe_click(btn)
        search_inp = self.wait_visible(By.XPATH, "//input[@placeholder='Search cell line...']")
        self.clear_and_type(search_inp, line)
        self.safe_click(self.wait_clickable(By.XPATH, f"//button[normalize-space()='{line}']"))
        if line == "Other":
            custom_inp = self.wait_visible(By.XPATH, "//input[@placeholder='Enter custom cell line name']")
            self.clear_and_type(custom_inp, custom_name)

    def select_dropdown_by_label(self, label_text: str, value: str) -> str:
        sel = Select(self.driver.find_element(By.XPATH, f"//label[contains(., '{label_text}')]/following-sibling::select"))
        sel.select_by_value(value)
        return sel.first_selected_option.get_attribute("value")

    def create_experiment(self, title: str, compound: str, notes: str, microscopy: bool = False) -> None:
        if microscopy:
            self.safe_click(self.driver.find_element(*self.MICROSCOPY_BTN))
        self.clear_and_type(self.driver.find_element(*self.TITLE_INPUT), title)
        self.clear_and_type(self.driver.find_element(*self.COMPOUND_INPUT), compound)
        self.clear_and_type(self.driver.find_element(By.TAG_NAME, "textarea"), notes)
        self.safe_click(self.driver.find_element(*self.CREATE_BTN))
        self.wait_visible(By.ID, "experiment-workspace-root", timeout=15)
