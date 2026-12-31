import { commonEn, commonZhCN } from "./common";
import { shellEn, shellZhCN } from "./shell";
import { homeEn, homeZhCN } from "./home";
import { chatEn, chatZhCN } from "./chat";
import { chatCoreEn, chatCoreZhCN } from "./chatCore";
import { learningEn, learningZhCN } from "./learning";
import { learningDataEn, learningDataZhCN } from "./learningData";
import { settingsEn, settingsZhCN } from "./settings";
import { settingsMoreEn, settingsMoreZhCN } from "./settingsMore";
import { dialogsEn, dialogsZhCN } from "./dialogs";
import { pluginsHostEn, pluginsHostZhCN } from "./pluginsHost";
import { errorsEn, errorsZhCN } from "./errors";
import { contentEn, contentZhCN } from "./content";
import { pluginsBuiltinEn, pluginsBuiltinZhCN } from "./pluginsBuiltin";
import { residualEn, residualZhCN } from "./residual";

export const enMessages = {
	...commonEn,
	...shellEn,
	...homeEn,
	...chatEn,
	...chatCoreEn,
	...learningEn,
	...learningDataEn,
	...settingsEn,
	...settingsMoreEn,
	...dialogsEn,
	...pluginsHostEn,
	...errorsEn,
	...contentEn,
	...pluginsBuiltinEn,
	...residualEn,
};

export type MessageKey = keyof typeof enMessages;

const zhCN = {
	...commonZhCN,
	...shellZhCN,
	...homeZhCN,
	...chatZhCN,
	...chatCoreZhCN,
	...learningZhCN,
	...learningDataZhCN,
	...settingsZhCN,
	...settingsMoreZhCN,
	...dialogsZhCN,
	...pluginsHostZhCN,
	...errorsZhCN,
	...contentZhCN,
	...pluginsBuiltinZhCN,
	...residualZhCN,
};

/** Every English message must have a Chinese counterpart. */
export const zhCNMessages: Record<MessageKey, string> = zhCN;
