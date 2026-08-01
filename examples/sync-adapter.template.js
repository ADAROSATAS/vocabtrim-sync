/*
 * 在应用启动前加载本文件，或把同等实现放到构建入口之前。
 * 同步层只接收和返回一个完整快照，不应拆分词表。
 */
window.VOCABTRIM_SYNC_ADAPTER = {
  async upload(snapshot) {
    // TODO: 使用你选择的个人远端存储，把 snapshot 整体写入。
    // 失败时请 throw Error，让界面显示错误提示。
    throw new Error("请实现上传适配器");
  },

  async download() {
    // TODO: 从远端读取并返回完整 snapshot 对象或其 JSON 字符串。
    // 远端没有数据时请给出明确错误，不要返回部分词表。
    throw new Error("请实现下载适配器");
  }
};
