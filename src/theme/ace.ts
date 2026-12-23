/**
 * Ace 主题的 naive 组件外观。
 *
 * 这些页面是从 Bootstrap 3 的旧站迁过来的，弹窗必须是旧站那副样子（4px 圆角、
 * 16px/700 的标题、白底描边按钮 + #3276b1 主按钮）。以前 calendar / roles / users /
 * profile / gallery / media 六个页面各抄了一份同样的 `aceDialogTheme`，改一次要改六处，
 * 现在统一从这里取。
 */
export const aceDialogTheme = {
  Card: {
    borderRadius: '4px',
    borderColor: '#e5e5e5',
    titleTextColor: '#333',
    titleFontWeight: '700',
    titleFontSizeSmall: '16px',
    titleFontSizeMedium: '16px',
    titleFontSizeLarge: '16px',
    titleFontSizeHuge: '16px',
  },
  Button: {
    borderRadiusMedium: '4px',
    color: '#fff',
    colorHover: '#f5f5f5',
    colorPressed: '#ebebeb',
    border: '1px solid #ccc',
    borderHover: '1px solid #adadad',
    borderPressed: '1px solid #adadad',
    textColor: '#333',
    textColorHover: '#333',
    textColorPressed: '#333',
    textColorFocus: '#333',
    colorPrimary: '#3276b1',
    colorHoverPrimary: '#2a6496',
    colorPressedPrimary: '#285e8e',
    borderPrimary: '1px solid #285e8e',
    borderHoverPrimary: '1px solid #285e8e',
    borderPressedPrimary: '1px solid #285e8e',
    textColorPrimary: '#fff',
    textColorHoverPrimary: '#fff',
    textColorPressedPrimary: '#fff',
  },
};

/** 旧站弹窗的 class（padding/分隔线在 styles/ace-dialog.less 里，非 scoped：modal 会被 teleport 到 body） */
export const ACE_DIALOG_CLASS = 'ace-dialog';
