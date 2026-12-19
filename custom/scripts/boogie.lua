--Boogie Down: helpers shared by every card in the archetype
if not Boogie then
	Boogie={}
end
SET_BOOGIE_DOWN=0xfa1
TOKEN_BOOGIE=912000199
CARD_BOOGIE_DANCE_FLOOR=912000101
CARD_BOOGIE_BOOGEYMAN=912000111
Boogie.DANCES={TYPE_FUSION,TYPE_SYNCHRO,TYPE_XYZ,TYPE_LINK}
Boogie.DANCE_MASK=TYPE_FUSION|TYPE_SYNCHRO|TYPE_XYZ|TYPE_LINK
Boogie.MAX_TOKENS=3

--The card types (Fusion, Synchro, Xyz, Link) a card counts as for "Boogie Down" effects. Boogeyman counts as all four.
function Boogie.TypesOf(c)
	if c:IsCode(CARD_BOOGIE_BOOGEYMAN) then return Boogie.DANCE_MASK end
	return c:GetType()&Boogie.DANCE_MASK
end
function Boogie.IsDancer(c)
	return c:IsFaceup() and c:IsSetCard(SET_BOOGIE_DOWN) and c:IsMonster()
end
--"the number of card types (Fusion, Synchro, Xyz, Link) among "Boogie Down" monsters you control"
function Boogie.DanceCount(tp,exc)
	local mask=0
	for tc in Duel.GetMatchingGroup(Boogie.IsDancer,tp,LOCATION_MZONE,0,exc):Iter() do
		mask=mask|Boogie.TypesOf(tc)
	end
	local n=0
	for _,t in ipairs(Boogie.DANCES) do
		if mask&t~=0 then n=n+1 end
	end
	return n,mask
end
function Boogie.Dances(n)
	return function(e) return Boogie.DanceCount(e:GetHandlerPlayer())>=n end
end

--Boogie Tokens
function Boogie.IsToken(c)
	return c:IsFaceup() and c:IsCode(TOKEN_BOOGIE)
end
function Boogie.TokenCount()
	return Duel.GetMatchingGroupCount(Boogie.IsToken,0,LOCATION_MZONE,LOCATION_MZONE,nil)
end
--How many Boogie Tokens tp could put on the opponent's field now (max. 3 per field)
function Boogie.TokenRoom(tp)
	if not Duel.IsPlayerCanSpecialSummonMonster(tp,TOKEN_BOOGIE,0,TYPES_TOKEN,0,0,1,RACE_FIEND,ATTRIBUTE_DARK,POS_FACEUP_DEFENSE,1-tp) then return 0 end
	local free=Duel.GetLocationCount(1-tp,LOCATION_MZONE,tp)
	local left=Boogie.MAX_TOKENS-Duel.GetMatchingGroupCount(Boogie.IsToken,tp,0,LOCATION_MZONE,nil)
	local n=math.min(free,left)
	if n>1 and Duel.IsPlayerAffectedByEffect(tp,CARD_BLUEEYES_SPIRIT) then n=1 end
	return math.max(n,0)
end
--Special Summon up to max Boogie Tokens to the opponent's field in Defense Position. Returns how many.
function Boogie.PlaceTokens(e,tp,max)
	local room=math.min(max or 1,Boogie.TokenRoom(tp))
	if room<=0 then return 0 end
	local n=room
	if room>1 then
		local opts={}
		for i=1,room do opts[i]=i end
		Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_SPSUMMON)
		n=Duel.AnnounceNumber(tp,table.unpack(opts))
	end
	for i=1,n do
		local token=Duel.CreateToken(tp,TOKEN_BOOGIE)
		if Duel.SpecialSummonStep(token,0,tp,1-tp,false,false,POS_FACEUP_DEFENSE) then
			local e1=Effect.CreateEffect(e:GetHandler())
			e1:SetType(EFFECT_TYPE_SINGLE)
			e1:SetProperty(EFFECT_FLAG_CANNOT_DISABLE|EFFECT_FLAG_UNCOPYABLE)
			e1:SetCode(EFFECT_CANNOT_BE_MATERIAL)
			e1:SetValue(aux.cannotmatfilter(SUMMON_TYPE_FUSION,SUMMON_TYPE_SYNCHRO,SUMMON_TYPE_XYZ,SUMMON_TYPE_LINK))
			e1:SetReset(RESET_EVENT|RESETS_STANDARD)
			token:RegisterEffect(e1,true)
		end
	end
	return Duel.SpecialSummonComplete()
end
function Boogie.TokenTarget(max)
	return function(e,tp,eg,ep,ev,re,r,rp,chk)
		if chk==0 then return Boogie.TokenRoom(tp)>0 end
		Duel.SetOperationInfo(0,CATEGORY_TOKEN,nil,max or 1,0,0)
		Duel.SetOperationInfo(0,CATEGORY_SPECIAL_SUMMON,nil,max or 1,0,0)
	end
end
function Boogie.TokenOperation(max)
	return function(e,tp) Boogie.PlaceTokens(e,tp,max) end
end

--"you cannot Special Summon from the Extra Deck, except "Boogie Down" monsters" (rest of this turn, or for count turns)
function Boogie.ExtraLock(e,tp,count)
	local c=e:GetHandler()
	local e1=Effect.CreateEffect(c)
	e1:SetType(EFFECT_TYPE_FIELD)
	e1:SetProperty(EFFECT_FLAG_PLAYER_TARGET)
	e1:SetCode(EFFECT_CANNOT_SPECIAL_SUMMON)
	e1:SetTargetRange(1,0)
	e1:SetTarget(function(_,sc) return sc:IsLocation(LOCATION_EXTRA) and not sc:IsSetCard(SET_BOOGIE_DOWN) end)
	e1:SetReset(RESET_PHASE|PHASE_END,count or 1)
	Duel.RegisterEffect(e1,tp)
	aux.addTempLizardCheck(c,tp,function(_,sc) return not sc:IsOriginalSetCard(SET_BOOGIE_DOWN) end,nil,nil,nil,count)
end

--"If this card is Normal or Special Summoned"
function Boogie.AddSummonTrigger(c,e1)
	e1:SetCode(EVENT_SUMMON_SUCCESS)
	c:RegisterEffect(e1)
	local e2=e1:Clone()
	e2:SetCode(EVENT_SPSUMMON_SUCCESS)
	c:RegisterEffect(e2)
end
--"You can Special Summon this card from your hand" while condition holds
function Boogie.AddSelfSummon(c,id,condition)
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,0))
	e1:SetCategory(CATEGORY_SPECIAL_SUMMON)
	e1:SetType(EFFECT_TYPE_IGNITION)
	e1:SetRange(LOCATION_HAND)
	e1:SetCountLimit(1,{id,0})
	e1:SetCondition(condition)
	e1:SetTarget(Boogie.SelfSummonTarget)
	e1:SetOperation(Boogie.SelfSummonOperation)
	c:RegisterEffect(e1)
	return e1
end
function Boogie.SelfSummonTarget(e,tp,eg,ep,ev,re,r,rp,chk)
	local c=e:GetHandler()
	if chk==0 then return Duel.GetLocationCount(tp,LOCATION_MZONE)>0 and c:IsCanBeSpecialSummoned(e,0,tp,false,false) end
	Duel.SetOperationInfo(0,CATEGORY_SPECIAL_SUMMON,c,1,0,0)
end
function Boogie.SelfSummonOperation(e,tp)
	local c=e:GetHandler()
	if c:IsRelateToEffect(e) then Duel.SpecialSummon(c,0,tp,tp,false,false,POS_FACEUP) end
end
--Search a card from the Deck
function Boogie.SearchTarget(filter)
	return function(e,tp,eg,ep,ev,re,r,rp,chk)
		if chk==0 then return Duel.IsExistingMatchingCard(filter,tp,LOCATION_DECK,0,1,nil,e,tp) end
		Duel.SetOperationInfo(0,CATEGORY_TOHAND,nil,1,tp,LOCATION_DECK)
	end
end
function Boogie.Search(tp,filter,e)
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_ATOHAND)
	local g=Duel.SelectMatchingCard(tp,filter,tp,LOCATION_DECK,0,1,1,nil,e,tp)
	if #g>0 then
		Duel.SendtoHand(g,nil,REASON_EFFECT)
		Duel.ConfirmCards(1-tp,g)
		return true
	end
	return false
end
